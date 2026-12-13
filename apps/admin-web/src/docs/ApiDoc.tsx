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
              "Admin session",
              <>
                <Code>POST /admin/login</Code> sets an HttpOnly cookie. State
                changes also need header <Code>X-CSRF-Token</Code> from login or{" "}
                <Code>/admin/me</Code>.
              </>,
              "Management routes and the console.",
            ],
          ]}
        />
        <p>
          Scopes: <Code>channel:read</Code>, <Code>channel:publish</Code>,{" "}
          <Code>device:read</Code>, <Code>device:write</Code>. A token reaches a
          channel only if its device is assigned to it and the token's optional{" "}
          <Code>allowedChannelIds</Code> (empty = all assigned) includes it.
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
                Body <Code>{'{"payload": …}'}</Code>. Returns 201 and the stored
                message.
              </>,
            ],
            [
              ep("GET", "/channels/{id}/messages"),
              <>
                token with <Code key="r">channel:read</Code>, or admin session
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
  "cursor": "1234"
}
`}</Pre>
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
        <H3>Read receipts</H3>
        <p>
          A token <Code>GET</Code> counts as that device having read everything
          returned, unless <Code>peek=true</Code>. A message is “read” once
          another device's <Code>lastReadCursor</Code> reaches its{" "}
          <Code>cursor</Code>. Admin reads never mark anything read.
        </p>
        <Pre label="shell">{`
curl -sS -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \\
  -d '{"payload":{"text":"hello"}}' ${origin}/api/v1/channels/$CHANNEL/messages

curl -sS -H "Authorization: Bearer $TOKEN" \\
  "${origin}/api/v1/channels/$CHANNEL/messages?after=1234&peek=true"
`}</Pre>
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
  "retentionCount": 30, "maxPayloadBytes": 2000, "createdAt": "…" }
`}</Pre>
      </Section>

      <Section id="admin" title="Admin routes (session cookie)">
        <p>
          “CSRF” means the <Code>X-CSRF-Token</Code> header is required. All are
          under <Code>/api/v1</Code>.
        </p>
        <Table
          head={["Endpoint", "CSRF", "Purpose"]}
          rows={[
            [
              ep("POST", "/admin/login"),
              "–",
              <>
                Body <Code>{'{"username","password"}'}</Code> →{" "}
                <Code>{"{admin, csrfToken}"}</Code> and cookie.
              </>,
            ],
            [
              ep("GET", "/admin/me"),
              "–",
              "Current admin and a fresh CSRF token.",
            ],
            [ep("POST", "/admin/logout"), "yes", "End the session."],
            [ep("GET", "/admin/operations"), "–", "Live/storage snapshot."],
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
            [ep("GET", "/channels?limit="), "–", "List channels (max 100)."],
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
              "Change name, retentionCount, maxPayloadBytes, status. Not type.",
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
              ep("GET", "/audit-events?limit=&before=&action=&prefix="),
              "–",
              <>
                Newest first; <Code>prefix=device.</Code> matches a family.
              </>,
            ],
          ]}
        />
        <Pre label="shell">{`
curl -sS -c jar -H 'Content-Type: application/json' \\
  -d '{"username":"admin","password":"…"}' ${origin}/api/v1/admin/login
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
              "requestId, channelId, payload",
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
          <li>Admin login: 10 attempts, then 1 per 6 s per address.</li>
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
