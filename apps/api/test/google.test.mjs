import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { URL, URLSearchParams } from "node:url";
import { AccountService, TokenBucketLimiter } from "@hub/application";
import { HmacCredentialSecrets } from "@hub/auth";
import { createGoogleSignIn } from "../dist/google.js";
import { buildServer } from "../dist/server.js";

const clientId = "123.apps.googleusercontent.com";
const base = "/api/v1/auth/google";
const redirectUri = `http://hub.test${base}/callback`;

const idToken = (claims) =>
  ["{}", JSON.stringify(claims), "sig"]
    .map((part) => Buffer.from(part).toString("base64url"))
    .join(".");
const goodClaims = (nonce) => ({
  iss: "https://accounts.google.com",
  aud: clientId,
  sub: "g-1",
  email: "Jo.Doe+x@gmail.com",
  exp: Date.now() / 1000 + 3600,
  nonce,
});

/** A pretend Google: replies with `claims(nonce)` for the flow under way. */
function pretendGoogle(claims = goodClaims, status = 200) {
  const seen = { nonce: null, calls: [] };
  const client = createGoogleSignIn(
    { clientId, clientSecret: "shh" },
    {
      fetch: async (url, init) => {
        seen.calls.push({ url, body: new URLSearchParams(init.body) });
        return globalThis.Response.json(
          { id_token: idToken(claims(seen.nonce)) },
          { status },
        );
      },
    },
  );
  return { client, seen };
}

function setup(t, { settings = {}, google = pretendGoogle(), limits } = {}) {
  const accounts = new Map();
  const identities = new Map();
  const audited = [];
  const created = [];
  const repo = {
    findByIdentity: async (_p, subject) =>
      accounts.get(identities.get(subject)) ?? null,
    signUpWithIdentity: async ({ subject, username, passwordHash }) => {
      if (identities.has(subject)) return { status: "identity_taken" };
      if (accounts.has(username)) return { status: "username_taken" };
      const account = {
        id: `id-${username}`,
        username,
        role: "user",
        status: "active",
        createdAt: new Date(),
        passwordHash,
      };
      accounts.set(username, account);
      identities.set(subject, username);
      return { status: "ok", account };
    },
    createSession: async (input) => ({
      ...input,
      id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    }),
  };
  const flags = {
    "signup.enabled": true,
    "signup.google": true,
    "welcome_chat.enabled": true,
    ...settings,
  };
  const service = new AccountService(
    repo,
    { hash: async (p) => `hash:${p.length}`, verify: async () => false },
    new HmacCredentialSecrets("x".repeat(32)),
    () => new Date(),
    { record: async (event) => audited.push(event) },
  );
  const api = buildServer({
    checkReadiness: async () => {},
    accounts: service,
    channels: {
      create: async (ownerId, input) => {
        created.push([ownerId, input.name]);
        return { id: "c1", ...input };
      },
    },
    settings: {
      get: async (key) => flags[key],
      publicConfig: async () => ({
        signupEnabled: flags["signup.enabled"],
        readOnly: false,
        notice: "",
      }),
    },
    cookieSecure: true,
    ...(google && { google: google.client }),
    ...(limits && { limits }),
  });
  t.after(() => api.close());

  const get = (url, cookie) =>
    api.inject({
      url,
      headers: { host: "hub.test", ...(cookie && { cookie }) },
    });
  const cookiesOf = (res) =>
    Object.fromEntries(res.cookies.map((c) => [c.name, c]));
  /** Goes to Google and comes back; returns the callback's response. */
  async function roundTrip(query = "") {
    const started = await get(`${base}/start${query}`);
    const to = new URL(started.headers.location);
    google.seen.nonce = to.searchParams.get("nonce");
    const flow = cookiesOf(started).hub_google_flow;
    const back = await get(
      `${base}/callback?code=abc&scope=x&state=${to.searchParams.get("state")}`,
      `hub_google_flow=${flow.value}`,
    );
    return { started, to, flow, back };
  }
  const finish = (ticket, username) =>
    api.inject({
      method: "POST",
      url: `${base}/signup`,
      headers: { cookie: `hub_google_signup=${ticket}` },
      payload: { username },
    });
  return {
    api,
    get,
    roundTrip,
    finish,
    cookiesOf,
    accounts,
    audited,
    created,
    google,
  };
}

test("a new person goes to Google, picks a username and is signed in; next time straight in", async (t) => {
  const s = setup(t);
  const { to, flow, back } = await s.roundTrip();
  assert.equal(to.origin, "https://accounts.google.com");
  assert.equal(to.searchParams.get("redirect_uri"), redirectUri);
  assert.equal(to.searchParams.get("scope"), "openid email");
  assert.equal(flow.sameSite, "Lax");
  assert.equal(flow.httpOnly && flow.secure, true);

  // The code is traded with our secret and the PKCE verifier that matches.
  const { url, body } = s.google.seen.calls[0];
  assert.equal(url, "https://oauth2.googleapis.com/token");
  assert.equal(body.get("client_secret"), "shh");
  assert.equal(body.get("redirect_uri"), redirectUri);
  assert.equal(
    createHash("sha256").update(body.get("code_verifier")).digest("base64url"),
    to.searchParams.get("code_challenge"),
  );

  assert.equal(back.headers.location, "/signup/google");
  const cookies = s.cookiesOf(back);
  assert.equal(cookies.hub_session, undefined, "no session yet");
  assert.equal(cookies.hub_google_flow.maxAge, 0, "one use");
  assert.equal(cookies.hub_google_signup.sameSite, "Strict");
  const ticket = cookies.hub_google_signup.value;
  assert.equal(s.accounts.size, 0, "nothing is stored before the username");

  const info = await s.get(`${base}/signup`, `hub_google_signup=${ticket}`);
  assert.deepEqual(info.json(), { suggestedUsername: "jo.doe" });

  assert.equal((await s.finish(ticket, "No Spaces")).statusCode, 400);
  const done = await s.finish(ticket, "jo.doe");
  assert.equal(done.statusCode, 201);
  assert.deepEqual(done.json().account, {
    id: "id-jo.doe",
    username: "jo.doe",
    role: "user",
  });
  assert.match(s.cookiesOf(done).hub_session.value, /^hubs_/);
  assert.equal(s.cookiesOf(done).hub_google_signup.maxAge, 0);
  assert.deepEqual(s.created, [["id-jo.doe", "General"]]);

  // The form sent twice signs in and makes nothing new.
  assert.equal((await s.finish(ticket, "other.name")).statusCode, 201);
  assert.equal(s.accounts.size, 1);
  assert.equal(s.created.length, 1);

  const again = await s.roundTrip();
  assert.equal(again.back.headers.location, "/overview");
  const session = s.cookiesOf(again.back).hub_session;
  assert.match(session.value, /^hubs_/);
  assert.equal(session.sameSite, "Strict");

  // The Google id and address are never written to the audit trail.
  assert.doesNotMatch(JSON.stringify(s.audited), /g-1|gmail/i);
  assert.deepEqual(s.audited[0].details, { method: "google" });
});

test("returns to a channel invitation, but never to an address from the URL", async (t) => {
  const s = setup(t);
  const { back } = await s.roundTrip("?next=join");
  assert.equal(back.headers.location, "/signup/google?next=join");
  await s.finish(s.cookiesOf(back).hub_google_signup.value, "jo.doe");
  const again = await s.roundTrip("?next=join");
  assert.equal(again.back.headers.location, "/join");
  const evil = await s.get(`${base}/start?next=https://evil.test`);
  assert.equal(evil.statusCode, 400);
});

test("a wrong or missing state never reaches Google; cancelling is said plainly", async (t) => {
  const s = setup(t);
  const { flow } = await s.roundTrip();
  const calls = s.google.seen.calls.length;
  const cookie = `hub_google_flow=${flow.value}`;
  const state = flow.value.split(".")[0];
  for (const [url, jar, reason] of [
    [`${base}/callback?code=a&state=${state}`, undefined, "expired"],
    [`${base}/callback?code=a&state=wrong`, cookie, "expired"],
    [`${base}/callback?code=a`, cookie, "expired"],
    [`${base}/callback?code=a&state=x&state=y`, cookie, "expired"],
    [
      `${base}/callback?error=access_denied&state=${state}`,
      cookie,
      "cancelled",
    ],
  ]) {
    const res = await s.get(url, jar);
    assert.equal(res.headers.location, `/login?google=${reason}`, url);
    assert.equal(s.cookiesOf(res).hub_session, undefined);
  }
  assert.equal(s.google.seen.calls.length, calls);
});

test("an ID token that is not for this sign-in, or an error from Google, signs nobody in", async (t) => {
  for (const change of [
    { aud: "other.apps.googleusercontent.com" },
    { iss: "https://evil.test" },
    { nonce: "another" },
    { exp: Date.now() / 1000 - 3600 },
    { sub: undefined },
  ]) {
    const s = setup(t, {
      google: pretendGoogle((nonce) => ({ ...goodClaims(nonce), ...change })),
    });
    const { back } = await s.roundTrip();
    assert.equal(
      back.headers.location,
      "/login?google=failed",
      JSON.stringify(change),
    );
  }
  const down = setup(t, { google: pretendGoogle(goodClaims, 500) });
  assert.equal(
    (await down.roundTrip()).back.headers.location,
    "/login?google=failed",
  );
});

test("the admin switches stop new people only, also when flipped halfway", async (t) => {
  for (const key of ["signup.enabled", "signup.google"]) {
    const settings = { [key]: true };
    const s = setup(t, { settings });
    const first = await s.roundTrip();
    const ticket = s.cookiesOf(first.back).hub_google_signup.value;
    await s.finish(ticket, "jo.doe");

    const closed = setup(t, { settings: { [key]: false } });
    const { back } = await closed.roundTrip();
    assert.equal(back.headers.location, "/login?google=closed");
    assert.equal((await closed.finish(ticket, "jo.doe")).statusCode, 403);
    assert.equal(closed.accounts.size, 0);
    const config = (await closed.get("/api/v1/public-config")).json();
    assert.equal(config.googleSignIn, true);
    assert.equal(config.googleSignup, false);

    // Somebody who already has an account still gets in.
    closed.accounts.set("jo.doe", s.accounts.get("jo.doe"));
    const known = setup(t);
    await known.finish(ticket, "jo.doe");
    assert.equal((await known.roundTrip()).back.headers.location, "/overview");
  }
});

test("a suspended account is refused and audited", async (t) => {
  const s = setup(t);
  const { back } = await s.roundTrip();
  const ticket = s.cookiesOf(back).hub_google_signup.value;
  await s.finish(ticket, "jo.doe");
  s.accounts.get("jo.doe").status = "disabled";
  const again = await s.roundTrip();
  assert.equal(again.back.headers.location, "/login?google=failed");
  assert.equal(s.cookiesOf(again.back).hub_session, undefined);
  assert.equal(s.audited.at(-1).details.reason, "account_disabled");
  assert.equal((await s.finish(ticket, "jo.doe")).statusCode, 400);
});

test("forged sign-up tickets are refused and counted", async (t) => {
  const bucket = (capacity) =>
    new TokenBucketLimiter({ capacity, refillPerSecond: 0.0001 });
  const s = setup(t, {
    limits: { login: bucket(50), authFailures: bucket(3), publish: bucket(1) },
  });
  const { back } = await s.roundTrip();
  const [payload, mac] = s.cookiesOf(back).hub_google_signup.value.split(".");
  const other = Buffer.from(
    JSON.stringify({ sub: "g-2", name: "", exp: Date.now() + 1e6 }),
  ).toString("base64url");
  assert.equal((await s.get(`${base}/signup`)).statusCode, 400);
  for (const bad of [`${other}.${mac}`, `${payload}.${"A".repeat(43)}`, "x"]) {
    assert.equal((await s.finish(bad, "jo.doe")).statusCode, 400);
  }
  assert.equal((await s.finish(`${payload}.${mac}`, "jo.doe")).statusCode, 429);
  assert.equal(s.accounts.size, 0);
});

test("without a Google client there are no routes and the config says so", async (t) => {
  const s = setup(t, { google: null });
  assert.equal((await s.get(`${base}/start`)).statusCode, 404);
  const config = (await s.get("/api/v1/public-config")).json();
  assert.equal(config.googleSignIn, false);
  assert.equal(config.googleSignup, false);
});
