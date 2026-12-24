import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { test } from "node:test";
import { loadConfig } from "../dist/config.js";

const databaseUrl = "postgresql://127.0.0.1/hub";
const credentialPepper = "x".repeat(32);
const base = { DATABASE_URL: databaseUrl, CREDENTIAL_PEPPER: credentialPepper };

test("defaults to a loopback address with secure cookies and rejects invalid bind settings", () => {
  assert.deepEqual(loadConfig(base), {
    databaseUrl,
    credentialPepper,
    host: "127.0.0.1",
    port: 3000,
    cookieSecure: true,
    trustedProxyHops: 0,
    databaseConnectTimeoutMs: 2000,
    production: false,
    liveWebSocketEnabled: true,
    auditRetentionDays: 90,
    androidAppFingerprints: [],
    objectStore: null,
    fcm: null,
    google: null,
  });
  const google = {
    GOOGLE_CLIENT_ID: "1.apps.googleusercontent.com",
    GOOGLE_CLIENT_SECRET: "shh",
  };
  assert.deepEqual(loadConfig({ ...base, ...google }).google, {
    clientId: "1.apps.googleusercontent.com",
    clientSecret: "shh",
  });
  for (const bad of [
    { GOOGLE_CLIENT_ID: google.GOOGLE_CLIENT_ID },
    { GOOGLE_CLIENT_SECRET: "shh" },
    { ...google, GOOGLE_CLIENT_ID: "typo" },
  ]) {
    assert.throws(
      () => loadConfig({ ...base, ...bad }),
      (err) => /GOOGLE_CLIENT_ID/.test(err.message) && !/shh/.test(err.message),
    );
  }
  assert.throws(
    () => loadConfig({ ...base, OBJECT_STORE_BUCKET: "files" }),
    /all of OBJECT_STORE_ENDPOINT/,
  );
  assert.deepEqual(
    loadConfig({
      ...base,
      OBJECT_STORE_ENDPOINT: "http://127.0.0.1:9000",
      OBJECT_STORE_BUCKET: "files",
      OBJECT_STORE_ACCESS_KEY_ID: "id",
      OBJECT_STORE_SECRET_ACCESS_KEY: "secret",
    }).objectStore,
    {
      endpoint: "http://127.0.0.1:9000",
      bucket: "files",
      accessKeyId: "id",
      secretAccessKey: "secret",
      region: "auto",
    },
  );
  assert.equal(
    loadConfig({
      ...base,
      OBJECT_STORE_ENDPOINT: "https://s3.us-east-005.backblazeb2.com",
      OBJECT_STORE_BUCKET: "files",
      OBJECT_STORE_ACCESS_KEY_ID: "id",
      OBJECT_STORE_SECRET_ACCESS_KEY: "secret",
    }).objectStore.region,
    "us-east-005",
  );
  assert.throws(() => loadConfig({ ...base, PORT: "65536" }), /PORT/);
  assert.throws(
    () => loadConfig({ ...base, ANDROID_APP_CERT_SHA256: "not-a-print" }),
    /ANDROID_APP_CERT_SHA256/,
  );
  assert.deepEqual(
    loadConfig({
      ...base,
      ANDROID_APP_CERT_SHA256: ` ${Array(32).fill("ab").join(":")} `,
    }).androidAppFingerprints,
    [Array(32).fill("AB").join(":")],
  );
  assert.throws(() => loadConfig({ ...base, HOST: "0.0.0.999" }), /HOST/);
});

test("the cookie Secure flag must be an explicit boolean", () => {
  assert.equal(
    loadConfig({ ...base, ADMIN_COOKIE_SECURE: "false" }).cookieSecure,
    false,
  );
  assert.throws(
    () => loadConfig({ ...base, ADMIN_COOKIE_SECURE: "no" }),
    /ADMIN_COOKIE_SECURE/,
  );
});

test("rejects a non-PostgreSQL URL without echoing credentials", () => {
  assert.throws(
    () =>
      loadConfig({
        ...base,
        DATABASE_URL: "https://hub:private@127.0.0.1/hub",
      }),
    (err) =>
      err.message.includes("DATABASE_URL") && !err.message.includes("private"),
  );
});

test("requires a long credential pepper and never echoes it", () => {
  const short = "short-secret-value";
  for (const CREDENTIAL_PEPPER of [undefined, "", short]) {
    assert.throws(
      () => loadConfig({ ...base, CREDENTIAL_PEPPER }),
      (err) =>
        err.message.includes("CREDENTIAL_PEPPER") &&
        !err.message.includes(short),
    );
  }
});

test("proxy trust is bounded and legacy true trusts only one hop", () => {
  assert.equal(
    loadConfig({ ...base, TRUST_PROXY: "true" }).trustedProxyHops,
    1,
  );
  assert.equal(
    loadConfig({ ...base, TRUST_PROXY: "false" }).trustedProxyHops,
    0,
  );
  assert.equal(
    loadConfig({ ...base, TRUST_PROXY_HOPS: "2" }).trustedProxyHops,
    2,
  );
  for (const value of ["1", "yes", "TRUE", ""]) {
    assert.throws(
      () => loadConfig({ ...base, TRUST_PROXY: value }),
      /TRUST_PROXY/,
      value,
    );
  }
  assert.throws(
    () => loadConfig({ ...base, TRUST_PROXY_HOPS: "6" }),
    /TRUST_PROXY_HOPS/,
  );
  assert.throws(
    () => loadConfig({ ...base, TRUST_PROXY_HOPS: "1", TRUST_PROXY: "true" }),
    /Set only one/,
  );
});

test("production requires secure cookies and verified TLS for remote PostgreSQL", () => {
  const prod = { ...base, NODE_ENV: "production" };
  assert.throws(
    () => loadConfig({ ...prod, ADMIN_COOKIE_SECURE: "false" }),
    /ADMIN_COOKIE_SECURE/,
  );
  const remote = "postgresql://db.example.test/hub";
  for (const DATABASE_URL of [
    remote,
    `${remote}?sslmode=disable`,
    `${remote}?sslmode=verify-full&sslmode=require`,
    `${databaseUrl}?host=db.example.test`,
  ]) {
    assert.throws(
      () => loadConfig({ ...prod, DATABASE_URL }),
      /sslmode=verify-full/,
    );
  }
  assert.equal(
    loadConfig({
      ...prod,
      DATABASE_URL: `${remote}?sslmode=verify-full`,
      DATABASE_CONNECT_TIMEOUT_MS: "8000",
    }).databaseConnectTimeoutMs,
    8000,
  );
  assert.throws(
    () => loadConfig({ ...prod, DATABASE_CONNECT_TIMEOUT_MS: "30001" }),
    /DATABASE_CONNECT_TIMEOUT_MS/,
  );
});

test("validates the audit retention period", () => {
  assert.equal(
    loadConfig({ ...base, AUDIT_RETENTION_DAYS: "30" }).auditRetentionDays,
    30,
  );
  for (const bad of ["0", "-1", "1.5", "abc", "99999"]) {
    assert.throws(
      () => loadConfig({ ...base, AUDIT_RETENTION_DAYS: bad }),
      /AUDIT_RETENTION_DAYS/,
    );
  }
});

test("production is REST-only unless WebSockets are explicitly enabled", () => {
  const prod = { ...base, NODE_ENV: "production" };
  assert.equal(loadConfig(prod).liveWebSocketEnabled, false);
  assert.equal(
    loadConfig({ ...prod, LIVE_WEBSOCKET_ENABLED: "true" })
      .liveWebSocketEnabled,
    true,
  );
  assert.equal(
    loadConfig({ ...base, LIVE_WEBSOCKET_ENABLED: "false" })
      .liveWebSocketEnabled,
    false,
  );
  assert.throws(
    () => loadConfig({ ...prod, LIVE_WEBSOCKET_ENABLED: "yes" }),
    /LIVE_WEBSOCKET_ENABLED/,
  );
});

test("the FCM key loads from JSON or base64, and errors never repeat it", () => {
  const key = JSON.stringify({
    project_id: "p",
    client_email: "e@p",
    private_key: "-----BEGIN PRIVATE KEY-----x",
  });
  const expected = {
    projectId: "p",
    clientEmail: "e@p",
    privateKey: "-----BEGIN PRIVATE KEY-----x",
  };
  assert.deepEqual(
    loadConfig({ ...base, FCM_SERVICE_ACCOUNT: key }).fcm,
    expected,
  );
  const encoded = Buffer.from(key).toString("base64");
  assert.deepEqual(
    loadConfig({ ...base, FCM_SERVICE_ACCOUNT: encoded }).fcm,
    expected,
  );
  for (const bad of ["sekret", '{"project_id":"sekret"}']) {
    assert.throws(
      () => loadConfig({ ...base, FCM_SERVICE_ACCOUNT: bad }),
      (err) =>
        /FCM service account/.test(err.message) && !/sekret/.test(err.message),
    );
  }
});
