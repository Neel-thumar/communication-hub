import {
  Callout,
  Code,
  Endpoint,
  H1,
  H3,
  Lead,
  Pre,
  Section,
  Table,
  origin,
} from "./parts";

const ep = (method: string, path: string) => (
  <Endpoint key={method + path} method={method} path={path} />
);

export function ApiDoc() {
  return (
    <>
      <H1>API reference</H1>
      <Lead>
        Version 1, JSON over HTTPS. Base URL: <Code>{origin}/api/v1</Code>. IDs
        are UUIDs; timestamps are ISO 8601 strings.
      </Lead>

      <Section id="auth" title="Authentication">
        <Table
          head={["Kind", "How", "Used for"]}
          rows={[
            [
              "Device token",
              <>
                Header <Code>Authorization: Bearer &lt;token&gt;</Code>
              </>,
              "Publishing, reading, WebSocket, device self-service.",
            ],
            [
              "Account session",
              <>
                <Code>POST /auth/login</Code> sets an HttpOnly cookie. State
                changes also need header <Code>X-CSRF-Token</Code> from login or{" "}
                <Code>/auth/me</Code>.
              </>,
              "Management routes and the console; everything is scoped to your account.",
            ],
            [
              "App session",
              <>
                <Code>POST /auth/app-login</Code> returns a <Code>hubs_…</Code>{" "}
                token. Send it as <Code>Authorization: Bearer</Code>; no cookie,
                no CSRF header.
              </>,
              "Native apps: the same account routes. Lasts 365 days, ends after 60 days unused, on logout or a password change.",
            ],
          ]}
        />
        <p>
          <Code>GET /capabilities</Code> (no auth) says what this hub supports:{" "}
          <Code>features</Code> (for example <Code>app-sessions</Code>,{" "}
          <Code>changes-wait</Code>), whether the WebSocket is on, and its
          limits, so clients need not hard-code them.
        </p>
        <p>
          Scopes: <Code>channel:read</Code>, <Code>channel:publish</Code>,{" "}
          <Code>device:read</Code>, <Code>device:write</Code>,{" "}
          <Code>channel:manage</Code> (app pairings: leave, remove, roles,
          disable and <Code>PUT /channels/&#123;id&#125;/key-id</Code> as the
          owner account). <Code>POST /devices/me/token/refresh</Code> swaps a
          token for a fresh one. A token reaches a channel only if its device is
          assigned to it and the token's optional <Code>allowedChannelIds</Code>{" "}
          (empty = all assigned) includes it.
        </p>
      </Section>

      <Section id="errors" title="Errors">
        <Pre label="error body">{`
{ "error": { "code": "not_found", "message": "…", "requestId": "…" } }
`}</Pre>
        <Table
          head={["Status", "code", "Meaning"]}
          rows={[
            [
              <Code key="a">400</Code>,
              "bad_request",
              "Invalid body/query: wrong type, unknown field, too large.",
            ],
            [
              <Code key="b">401</Code>,
              "unauthorized",
              "Missing, invalid, expired or revoked credential, or disabled device. Always the same reply.",
            ],
            [
              <Code key="c">403</Code>,
              "forbidden",
              "Valid credential, missing scope or CSRF token.",
            ],
            [
              <Code key="d">404</Code>,
              "not_found",
              "Missing, disabled or unassigned channel/resource (indistinguishable).",
            ],
            [
              <Code key="e">429</Code>,
              "rate_limited",
              <>
                Back off for the <Code>Retry-After</Code> seconds.
              </>,
            ],
            [
              <Code key="f">5xx</Code>,
              "internal_error",
              <>
                Retry later; quote <Code>requestId</Code> to the operator.
              </>,
            ],
          ]}
        />
        <p>Request bodies are validated strictly: unknown fields return 400.</p>
      </Section>

      <Section id="health" title="Health">
        <Table
          head={["Endpoint", "Auth", "Purpose"]}
          rows={[
            [
              ep("GET", "/health"),
              "none",
              <>
                Liveness: <Code>{'{"status":"ok"}'}</Code>
              </>,
            ],
            [
              ep("GET", "/ready"),
              "none",
              "Readiness incl. database (200 or 503). May wake a sleeping database.",
            ],
          ]}
        />
      </Section>

      <Section id="messages" title="Publishing and reading messages">
        <Table
          head={["Endpoint", "Auth", "Purpose"]}
          rows={[
            [
              ep("POST", "/channels/{id}/messages"),
              <>
                token, <Code key="p">channel:publish</Code>
              </>,
              <>
                Body <Code>{'{"payload": …, "replyTo": "message id"}'}</Code> (
                <Code>replyTo</Code> optional). Returns 201 and the stored
                message.
              </>,
            ],
            [
              ep("GET", "/channels/{id}/messages"),
              <>
                token with <Code key="r">channel:read</Code>, or the owner’s
                session
              </>,
              <>
                Newest first. Query: <Code>limit</Code> 1–100 (default 30),{" "}
                <Code>before</Code> cursor, <Code>after</Code> cursor,{" "}
                <Code>peek=true</Code>.
              </>,
            ],
          ]}
        />
        <H3>Payload rules</H3>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <b>chat</b> channel: payload is exactly{" "}
            <Code>{'{"text": "1–2000 chars"}'}</Code>.
          </li>
          <li>
            <b>json</b> channel: any non-null JSON, within the channel's{" "}
            <Code>maxPayloadBytes</Code> (max 64 KiB, depth 32).
          </li>
        </ul>
        <H3>Message object</H3>
        <Pre label="json">{`
{
  "id": "uuid",
  "channelId": "uuid",
  "senderDeviceId": "uuid",
  "type": "chat",
  "payload": { "text": "hello" },
  "createdAt": "2026-12-13T10:00:00.000Z",
  "cursor": "1234",
  "replyTo": null            // or the id of the message this answers
}
`}</Pre>
        <H3>Replies</H3>
        <p>
          Send <Code>replyTo</Code> with the id of a message in the{" "}
          <b>same channel</b> (otherwise 400). It comes back as{" "}
          <Code>replyTo</Code> on every message, over REST and live frames. The
          original may later be removed by retention: the reply keeps its{" "}
          <Code>replyTo</Code>, so when you cannot find that id among your
          messages show “original removed”.
        </p>
        <H3>List response and paging</H3>
        <Pre label="json">{`
{
  "messages": [ /* newest first */ ],
  "nextCursor": "1200",            // null when no older messages
  "readers": [ { "deviceId": "uuid", "lastReadCursor": "1234", "lastReadAt": "…" } ],
  "devices": [ { "id": "uuid", "name": "Phone" } ]   // names for ids above
}
`}</Pre>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Older pages: pass <Code>nextCursor</Code> as <Code>before</Code>.
          </li>
          <li>
            New messages: pass the highest <Code>cursor</Code> you have seen as{" "}
            <Code>after</Code>; you get the oldest messages newer than it. Use
            this for polling.
          </li>
          <li>
            Cursors are numeric strings that increase per message; treat them as
            opaque except for comparing.
          </li>
        </ul>
        <H3>Sync recipe: fetch only what is new</H3>
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            First load: <Code>GET …/messages?limit=100</Code> (newest first).
            Keep the highest <Code>cursor</Code> as your <b>sync cursor</b>;
            page older history with <Code>before=nextCursor</Code> only when the
            user scrolls up.
          </li>
          <li>
            Afterwards:{" "}
            <Code>GET …/messages?after=SYNC_CURSOR&amp;peek=true</Code> returns
            only newer messages, oldest first. An empty list is a tiny reply.
            Advance the sync cursor to the last one returned. If you got a full
            page, repeat until fewer than <Code>limit</Code> come back.
          </li>
          <li>
            Over WebSocket: subscribe with <Code>after=SYNC_CURSOR</Code>; the
            hub replays what you missed, then streams. If <Code>truncated</Code>{" "}
            is true, finish with the REST call above.
          </li>
          <li>
            Dedupe by <Code>id</Code> (a message can arrive over both REST and
            live), and store the sync cursor and messages per channel. Retention
            deletes old messages server-side; keep your local copy if you need
            it.
          </li>
          <li>
            Many channels: loop{" "}
            <Code>GET /devices/me/changes?after=GLOBAL&amp;wait=25</Code> and
            run step 2 only for the channels it lists. Cursors are one global
            sequence, so a single <Code>GLOBAL</Code> covers every channel.
            Treat it as a hint; step 2 per channel stays the source of truth.
          </li>
        </ol>
        <H3>Read receipts</H3>
        <p>
          A token <Code>GET</Code> counts as that device having read everything
          returned, unless <Code>peek=true</Code>. A message is “read” once
          another device's <Code>lastReadCursor</Code> reaches its{" "}
          <Code>cursor</Code>. Reads with a session never mark anything read.
        </p>
        <Pre label="shell">{`
curl -sS -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \\
  -d '{"payload":{"text":"hello"}}' ${origin}/api/v1/channels/$CHANNEL/messages

curl -sS -H "Authorization: Bearer $TOKEN" \\
  "${origin}/api/v1/channels/$CHANNEL/messages?after=1234&peek=true"
`}</Pre>
      </Section>

      <Section id="encryption" title="Optional encryption (enc1)">
        <p>
          Off by default. The channel owner can turn it on (
          <Code>PATCH /channels/{"{id}"}</Code> with{" "}
          <Code>{'{"encrypted": true}'}</Code>, or in the console). The server
          never holds keys and cannot decrypt: it only checks that a published
          payload <i>looks like</i> the envelope below, so plaintext is not sent
          by accident. Any app can implement it.
        </p>
        <H3>Key and envelope</H3>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Key: 32 random bytes, written as base64url (43 characters). Made and
            kept by the clients; share it yourselves.
          </li>
          <li>
            <Code>keyId</Code>: the first 8 hex characters of SHA-256 of the key
            bytes. It lets a client tell “wrong key” from “damaged”. Test
            vector: the bytes <Code>00 01 … 1f</Code> (base64url{" "}
            <Code>AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8</Code>) have keyId{" "}
            <Code>630dcd29</Code>.
          </li>
          <li>
            Cipher: AES-256-GCM, a fresh random 12-byte IV per message, no
            additional data. Output = base64url(IV + ciphertext + tag).
          </li>
          <li>
            <b>chat</b> channel:{" "}
            <Code>{'{"text": "enc1.<keyId>.<output>"}'}</Code>. The plaintext is
            the message text (up to 2000 characters); the envelope may be up to
            11,000 characters.
          </li>
          <li>
            <b>json</b> channel:{" "}
            <Code>{'{"enc": "1", "kid": "<keyId>", "ct": "<output>"}'}</Code>{" "}
            where the plaintext is the JSON-encoded value.
          </li>
          <li>
            Messages sent before encryption was turned on stay plain. A client
            without the key should show “Encrypted message” and offer to add the
            key.
          </li>
        </ul>
        <Pre label="javascript (Web Crypto)">{`
const b64 = (u8) => btoa(String.fromCharCode(...u8))
  .replace(/\\+/g, "-").replace(/\\//g, "_").replace(/=+$/, "");
const unb64 = (s) => Uint8Array.from(
  atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function keyId(keyBytes) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", keyBytes));
  return [...h.slice(0, 4)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function encrypt(keyB64, text) {
  const raw = unb64(keyB64);
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt"]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(text)));
  return "enc1." + (await keyId(raw)) + "." + b64(new Uint8Array([...iv, ...sealed]));
}
async function decrypt(keyB64, envelope) {
  const [, kid, data] = envelope.split(".");
  const raw = unb64(keyB64);
  if (kid !== (await keyId(raw))) return null; // wrong key
  const bytes = unb64(data);
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
  try {
    return new TextDecoder().decode(
      await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, key, bytes.slice(12)));
  } catch { return null; }
}
`}</Pre>
        <Callout title="Honest limits">
          <p>
            The server still sees who sent a message, when, how large it is and
            in which channel. A lost key means lost messages. There is no
            forward secrecy. After a key change, old messages need the old key.
            Anyone who gets the key can read everything sent with it.
          </p>
        </Callout>
      </Section>

      <Section id="device" title="Device self-service (token)">
        <Table
          head={["Endpoint", "Auth", "Purpose"]}
          rows={[
            [
              ep("GET", "/devices/me"),
              <>
                token, <Code key="d">device:read</Code>
              </>,
              "The device and the credential used (no secret).",
            ],
            [
              ep("GET", "/devices/me/channels"),
              <>
                token, <Code key="c">channel:read</Code>
              </>,
              <>
                Device, scopes, <Code>expiresAt</Code> and the channels this
                token may use now. Use it to discover channel IDs.
              </>,
            ],
            [
              ep("PATCH", "/devices/me"),
              <>
                token, <Code key="w">device:write</Code>
              </>,
              <>
                Body <Code>{'{"name"}'}</Code>: rename itself.
              </>,
            ],
            [
              ep("GET", "/devices/me/changes"),
              <>
                token, <Code key="c">channel:read</Code>
              </>,
              <>
                Query <Code>after</Code> (cursor) and <Code>wait</Code> (0-25
                s). Reply{" "}
                <Code>
                  {
                    "{cursor, channels:[{channelId, latestCursor, latestAt}], channelIds}"
                  }
                </Code>
                : only channels with messages newer than <Code>after</Code>.
                Pass <Code>cursor</Code> back next time. With <Code>wait</Code>{" "}
                an empty answer is held until a message arrives (two waiting
                requests per token). <Code>channelIds</Code> lists every usable
                channel, to spot added or removed chats. Add{" "}
                <Code>readsAfter</Code> for other devices' read positions (read
                ticks) and <Code>peersVersion</Code> to be woken when someone
                comes online or changes photo.
              </>,
            ],
            [
              ep("GET", "/devices/me/peers"),
              <>
                token, <Code key="c">channel:read</Code>
              </>,
              <>
                Other devices in your chats with <Code>online</Code>,{" "}
                <Code>lastSeenAt</Code> and <Code>avatarVersion</Code>.
              </>,
            ],
            [
              ep("PUT", "/devices/me/avatar"),
              <>
                token, <Code key="w">device:write</Code>
              </>,
              <>
                Profile photo: raw JPEG, PNG or WebP, up to 512 KiB.{" "}
                <Code>GET /devices/{"{id}"}/avatar</Code> reads it (chat peers
                only); <Code>DELETE</Code> removes it.
              </>,
            ],
            [
              ep("POST", "/channels/{id}/blobs"),
              <>
                token, <Code key="p">channel:publish</Code>
              </>,
              <>
                Share a file (already encrypted): announce its <Code>size</Code>
                , PUT the bytes to the returned link, then{" "}
                <Code>POST /blobs/{"{id}"}/complete</Code>. Receivers{" "}
                <Code>GET /blobs/{"{id}"}</Code> for a download link and{" "}
                <Code>POST /blobs/{"{id}"}/ack</Code>; the file is deleted once
                everyone has it, or after 14 days (then 410).
              </>,
            ],
            [
              ep("POST", "/devices/me/sign-out"),
              <>
                token, <Code key="w">device:write</Code>
              </>,
              <>
                Disables this device: all its tokens stop working and it no
                longer counts toward the account&apos;s device limit. The owner
                can turn it back on.
              </>,
            ],
            [
              ep("POST", "/device/login"),
              "none",
              <>
                Body <Code>{'{"deviceName","token"}'}</Code>; same reply as{" "}
                <Code>/devices/me/channels</Code>. Wrong name or token = same
                401.
              </>,
            ],
          ]}
        />
        <Pre label="channel object">{`
{ "id": "uuid", "type": "chat" | "json", "name": "alerts", "status": "active",
  "retentionCount": 30, "maxPayloadBytes": 2000, "encrypted": false,
  "createdAt": "…" }
`}</Pre>
      </Section>

      <Section id="admin" title="Account routes (session cookie or app token)">
        <p>
          “CSRF” means the <Code>X-CSRF-Token</Code> header is required. All are
          under <Code>/api/v1</Code>. You only ever see and change your own
          devices, channels and tokens. Routes marked “admin” need an account
          with the admin role (others get 403) and never expose anyone&apos;s
          messages.
        </p>
        <Table
          head={["Endpoint", "CSRF", "Purpose"]}
          rows={[
            [
              ep("POST", "/auth/login"),
              "–",
              <>
                Body <Code>{'{"username","password"}'}</Code> →{" "}
                <Code>{"{account, csrfToken}"}</Code> and cookie.
              </>,
            ],
            [
              ep("POST", "/auth/app-login"),
              "–",
              <>
                Body <Code>{'{"username","password","label"?}'}</Code> →{" "}
                <Code>{"{account, token, session, idleTimeoutSeconds}"}</Code>.
                No cookie; use the token as a bearer (no CSRF needed).
              </>,
            ],
            [
              ep("GET", "/auth/app-sessions"),
              "–",
              <>
                Your app sign-ins (label, dates, <Code>current</Code>).
              </>,
            ],
            [
              ep("DELETE", "/auth/app-sessions/:id"),
              "yes",
              "Sign one app out (204). An app token needs no CSRF.",
            ],
            [
              ep("POST", "/auth/signup"),
              "–",
              <>
                Body <Code>{'{"invite","username","password"}'}</Code>. Needs an
                admin’s signup link; makes a user and signs in (201).
              </>,
            ],
            [
              ep("GET", "/auth/me"),
              "–",
              "Current account (with role) and a fresh CSRF token.",
            ],
            [ep("POST", "/auth/logout"), "yes", "End the session."],
            [
              ep("GET", "/admin/operations"),
              "–",
              "Admin: live/storage snapshot.",
            ],
            [
              ep("POST", "/auth/reset"),
              "–",
              <>
                Body <Code>{'{"token","password"}'}</Code>. Spends an
                admin-issued one-time reset link (204, no sign-in; every session
                of that account ends). Any bad or expired link is the same 400.
              </>,
            ],
            [
              ep("GET", "/admin/accounts"),
              "–",
              <>
                Admin: accounts with <Code>maxDevices</Code>,{" "}
                <Code>maxChannels</Code> (null = default), usage counts and the
                platform <Code>defaults</Code>.
              </>,
            ],
            [
              ep("PATCH", "/admin/accounts/{id}"),
              "yes",
              <>
                Admin: <Code>{'{"status": "active"|"disabled"}'}</Code> to
                suspend (ends sessions, cuts device tokens) or reactivate,
                and/or <Code>maxDevices</Code>, <Code>maxChannels</Code>{" "}
                (integer 0–10000, or null for the default). Users only; not
                yourself.
              </>,
            ],
            [
              ep("DELETE", "/admin/accounts/{id}"),
              "yes",
              "Admin: delete a user with their devices, channels and messages (204). Not yourself, not admins.",
            ],
            [
              ep("POST", "/admin/accounts/{id}/reset-link"),
              "yes",
              <>
                Admin: one-time password reset link for a user →{" "}
                <Code>{"{token, expiresAt, username}"}</Code>, shown once, valid
                24 h. Page to open: <Code>/reset#&lt;token&gt;</Code>.
              </>,
            ],
            [
              ep("GET", "/admin/stats"),
              "–",
              "Admin: counts (accounts, devices, channels, messages, guests, open reports, invitations), a 14-day daily series and audit events of the last 24 h. No content.",
            ],
            [
              ep("GET", "/admin/settings"),
              "–",
              "Admin: every platform flag with its type, range, default and current value.",
            ],
            [
              ep("PATCH", "/admin/settings"),
              <>
                <Code>{'{"changes": {"signup.enabled": false}}'}</Code>
              </>,
              "Admin: change flags (all or nothing, audited). Applies within seconds, no restart.",
            ],
            [
              ep("GET", "/public-config"),
              "–",
              "No sign-in: whether sign-up is open, whether the hub is read-only, and the admin's notice.",
            ],
            [
              ep("GET", "/admin/reports"),
              "–",
              "Admin: channel reports, metadata only (no channel name, no messages).",
            ],
            [
              ep("POST", "/admin/reports/{id}/resolve"),
              "yes",
              <>
                Admin: <Code>{'{"action": "dismiss"|"disable_channel"}'}</Code>.
              </>,
            ],
            [
              ep("POST", "/channels/{id}/report"),
              "yes",
              <>
                Member: <Code>{'{"reason"}'}</Code> (1–500 characters, once per
                open report). 204.
              </>,
            ],
            [
              ep("GET", "/admin/signup-links"),
              "–",
              "Admin: list signup links (never the secret).",
            ],
            [
              ep("POST", "/admin/signup-links"),
              "yes",
              <>
                Admin: <Code>{'{"label"?,"maxUses"?,"ttlDays"?}'}</Code> →{" "}
                <Code>{"{link, token}"}</Code>; the token is shown once.
              </>,
            ],
            [
              ep("DELETE", "/admin/signup-links/{id}"),
              "yes",
              "Admin: revoke a signup link (204).",
            ],
            [
              ep("GET", "/devices?limit="),
              "–",
              "List devices (default 50, max 100).",
            ],
            [
              ep("POST", "/devices"),
              "yes",
              <>
                Register <Code>{'{"name"}'}</Code> (201).
              </>,
            ],
            [
              ep("PATCH", "/devices/{id}"),
              "yes",
              <>
                Change <Code>name</Code> and/or <Code>status</Code>{" "}
                (active|disabled).
              </>,
            ],
            [ep("POST", "/devices/{id}/disable"), "yes", "Disable a device."],
            [
              ep("POST", "/devices/{id}/pairing-code"),
              "yes",
              <>
                One of your own devices. Optional{" "}
                <Code>{'{"scopes"?, "ttlDays"?}'}</Code> for the token it will
                get. Returns <Code>{"{code, expiresAt}"}</Code>, e.g.{" "}
                <Code>ABCD-EFGH</Code>, shown once, valid 10 minutes, at most
                three unused per device.
              </>,
            ],
            [
              ep("POST", "/pair"),
              "–",
              <>
                Public. Body <Code>{'{"code"}'}</Code>. Trades a code for the
                device’s token once →{" "}
                <Code>{"{deviceName, token, scopes, expiresAt}"}</Code>. Any
                bad, used or expired code is the same 400; attempts are rate
                limited per address like sign-in.
              </>,
            ],
            [
              ep("GET", "/credentials?limit=&deviceId="),
              "–",
              "List credentials (default 100, max 200); never tokens.",
            ],
            [
              ep("POST", "/credentials"),
              "yes",
              <>
                <Code>
                  {"{deviceId, scopes, allowedChannelIds?, ttlDays?, label?}"}
                </Code>
                . 201, returns <Code>token</Code> once. ttl default 90, max 365.
              </>,
            ],
            [
              ep("PATCH", "/credentials/{id}"),
              "yes",
              <>
                Change <Code>label</Code> (null clears), <Code>scopes</Code>,{" "}
                <Code>allowedChannelIds</Code>, <Code>ttlDays</Code> (renews).
              </>,
            ],
            [ep("DELETE", "/credentials/{id}"), "yes", "Revoke (204)."],
            [
              ep("GET", "/channels?limit="),
              "–",
              <>
                Channels you belong to (max 100), each with your{" "}
                <Code>role</Code>: owner, member or readonly.
              </>,
            ],
            [
              ep("GET", "/channels/{id}/members"),
              "–",
              "Members of a channel you belong to (owner first). Also works with a device token that has channel:read; guests are not listed.",
            ],
            [
              ep("PATCH", "/channels/{id}/members/{accountId}"),
              "yes",
              <>
                Owner only: <Code>{'{"role"}'}</Code> member or readonly.
              </>,
            ],
            [
              ep("DELETE", "/channels/{id}/members/{accountId}"),
              "yes",
              "Owner only: remove a member and detach their devices (204).",
            ],
            [
              ep("POST", "/channels/{id}/leave"),
              "yes",
              "Leave a channel you don't own (204).",
            ],
            [
              ep("POST", "/channels/{id}/invites"),
              "yes",
              <>
                Owners and members.{" "}
                <Code>
                  {
                    "{audience: account|anyone, role: member|readonly, ttlDays 1-90 (7), maxUses 1-10000|null (1), requireApproval, history: all|from_join (from_join), label?}"
                  }
                </Code>{" "}
                → <Code>{"{invite, token}"}</Code> (201). The token is shown
                once; the link to share is{" "}
                <Code>{origin}/join#&lt;token&gt;</Code> (the token stays in the
                fragment). With <Code>from_join</Code> new people only see
                messages sent after they join; <Code>all</Code> shows what is
                still stored.
              </>,
            ],
            [
              ep("GET", "/channels/{id}/invites"),
              "–",
              "Owner: every invitation. Member: only your own. Never the secret.",
            ],
            [
              ep("DELETE", "/channels/{id}/invites/{inviteId}"),
              "yes",
              "Revoke an invitation (204). Members can revoke their own.",
            ],
            [
              ep("POST", "/invites/preview"),
              "–",
              <>
                Public. <Code>{'{"token"}'}</Code> → channel name and type,
                audience, role, approval, history and who invited.
              </>,
            ],
            [
              ep("POST", "/invites/accept"),
              "yes",
              <>
                Signed in. <Code>{'{"token"}'}</Code> →{" "}
                <Code>
                  {"{status: joined|pending|already_member, channelId}"}
                </Code>
                .
              </>,
            ],
            [
              ep("POST", "/invites/guest"),
              "–",
              <>
                Public, only for <Code>anyone</Code> links.{" "}
                <Code>{'{"token","displayName"}'}</Code> (1-40 characters) →{" "}
                <Code>
                  {"{status: joined, token, deviceId, displayName, channelId}"}
                </Code>{" "}
                or <Code>{"{status: pending, requestToken}"}</Code> when the
                owner must approve. Use the returned guest token as a normal
                bearer token.
              </>,
            ],
            [
              ep("POST", "/invites/guest/status"),
              "–",
              <>
                Public. <Code>{'{"requestToken"}'}</Code> → pending, denied,
                gone, or joined with the token (delivered once).
              </>,
            ],
            [
              ep("GET", "/channels/{id}/requests"),
              "–",
              "Owner: people waiting for approval.",
            ],
            [
              ep("POST", "/channels/{id}/requests/{requestId}/approve"),
              "yes",
              "Owner: let the person in (204). Same path with /deny refuses.",
            ],
            [
              ep("GET", "/channels/{id}/guests"),
              "–",
              "Owner: guests who joined without an account.",
            ],
            [
              ep("DELETE", "/channels/{id}/guests/{guestId}"),
              "yes",
              "Owner: remove a guest; the token stops working (204).",
            ],
            [
              ep("GET", "/channels/{id}/blocks"),
              "–",
              "Owner: blocked accounts.",
            ],
            [
              ep("POST", "/channels/{id}/blocks"),
              "yes",
              <>
                Owner: <Code>{'{"accountId"}'}</Code> removes and bars a member
                (204).
              </>,
            ],
            [
              ep("DELETE", "/channels/{id}/blocks/{accountId}"),
              "yes",
              "Owner: unblock (204).",
            ],
            [
              ep("GET", "/devices/{id}/session"),
              "–",
              "View as device: what one of your devices can use, no token.",
            ],
            [
              ep("GET", "/devices/{id}/channels/{channelId}/messages"),
              "–",
              <>
                Read as your device (same query as the token route; recorded as
                that device).
              </>,
            ],
            [
              ep("POST", "/devices/{id}/channels/{channelId}/messages"),
              "yes",
              <>
                Send as your device: <Code>{'{"payload"}'}</Code> (201).
                Read-only members get 403.
              </>,
            ],
            [
              ep("POST", "/channels"),
              "yes",
              <>
                <Code>{"{type, name, retentionCount?, maxPayloadBytes?}"}</Code>{" "}
                (201). retention default 30, max 1000.
              </>,
            ],
            [
              ep("PATCH", "/channels/{id}"),
              "yes",
              "Change name, retentionCount, maxPayloadBytes, status, encrypted (owner only). Not type.",
            ],
            [ep("POST", "/channels/{id}/disable"), "yes", "Disable a channel."],
            [
              ep("GET", "/assignments?deviceId=&channelId="),
              "–",
              <>
                List <Code>{"{deviceId, channelId, assignedAt}"}</Code>.
              </>,
            ],
            [
              ep("PUT", "/devices/{id}/channels/{channelId}"),
              "yes",
              "Assign a channel to a device (204).",
            ],
            [
              ep("DELETE", "/devices/{id}/channels/{channelId}"),
              "yes",
              "Remove the assignment (204).",
            ],
            [
              ep("GET", "/admin/audit-events?limit=&before=&action=&prefix="),
              "–",
              <>
                Newest first; <Code>prefix=device.</Code> matches a family.
              </>,
            ],
          ]}
        />
        <Pre label="shell">{`
curl -sS -c jar -H 'Content-Type: application/json' \\
  -d '{"username":"alice","password":"…"}' ${origin}/api/v1/auth/login
curl -sS -b jar -H "X-CSRF-Token: $CSRF" -H 'Content-Type: application/json' \\
  -d '{"name":"Sensor 1"}' ${origin}/api/v1/devices
`}</Pre>
      </Section>

      <Section id="live" title="Live delivery (WebSocket)">
        <p>
          Connect to <Code>{origin.replace(/^http/, "ws")}/api/v1/live</Code>{" "}
          with the <Code>Authorization: Bearer</Code> header. Browsers cannot
          set that header and any request with an <Code>Origin</Code> header is
          refused, so use this from servers, scripts and agents. If the upgrade
          returns <Code>404</Code>, live delivery is disabled: use REST and do
          not retry in a loop.
        </p>
        <p>
          Every frame is one JSON object with <Code>"version": 1</Code>. The
          server first sends <Code>hello</Code>.
        </p>
        <Table
          head={["Client frame", "Fields", "Reply"]}
          rows={[
            [
              <Code key="s">subscribe</Code>,
              "requestId, channelId, after?",
              "Missed messages, then subscribed {replayed, truncated}",
            ],
            [
              <Code key="u">unsubscribe</Code>,
              "requestId, channelId",
              "unsubscribed",
            ],
            [
              <Code key="p">publish</Code>,
              "requestId, channelId, payload, replyTo?",
              "published {messageId, cursor}; subscribers get message",
            ],
            [<Code key="g">ping</Code>, "requestId", "pong"],
          ]}
        />
        <p>
          Server frames also include <Code>message</Code> (a message object),{" "}
          <Code>subscription.ended</Code> (<Code>channel_unavailable</Code> or{" "}
          <Code>access_revoked</Code>) and <Code>error</Code> (<Code>code</Code>
          , <Code>message</Code>, optional <Code>retryAfterMs</Code>). Pass your
          last <Code>cursor</Code> as <Code>after</Code> when resubscribing; if{" "}
          <Code>truncated</Code> is true, fetch the rest over REST. You receive
          your own published messages.
        </p>
        <p>
          Limits: 5 connections per token, 50 subscriptions per connection,
          80,000-byte frames, bursts of 30 then 10 frames/second. Close code{" "}
          <Code>4401</Code> means the credential was revoked or the device
          disabled; <Code>1008</Code> means you fell behind — reconnect and
          replay.
        </p>
        <Pre label="frames">{`
→ {"version":1,"type":"subscribe","requestId":"1","channelId":"<uuid>","after":"1234"}
← {"version":1,"type":"subscribed","requestId":"1","channelId":"<uuid>","replayed":0,"truncated":false}
→ {"version":1,"type":"publish","requestId":"2","channelId":"<uuid>","payload":{"text":"hi"}}
← {"version":1,"type":"message","channelId":"<uuid>","message":{…}}
`}</Pre>
      </Section>

      <Section id="limits" title="Rate limits">
        <ul className="list-disc space-y-1 pl-5">
          <li>Sign-in and signup: 10 attempts, then 1 per 6 s per address.</li>
          <li>Repeated bad bearer tokens: 20, then 1 per 3 s per address.</li>
          <li>Publishing: 60, then 20 per second per token.</li>
        </ul>
        <Callout title="Be gentle with idle polling">
          <p>
            The database may sleep when idle. Prefer polling at 5–30 s with{" "}
            <Code>after</Code> and <Code>peek=true</Code> over tight loops.
          </p>
        </Callout>
      </Section>
    </>
  );
}
