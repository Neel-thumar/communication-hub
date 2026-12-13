import { Link } from "react-router";
import { Callout, Code, H1, Lead, Pre, Section, Table, origin } from "./parts";

export function OverviewDoc() {
  return (
    <>
      <H1>Communication Hub documentation</H1>
      <Lead>
        A private, API-first message hub. Trusted devices, scripts and AI agents
        publish and read messages in named channels over REST (or WebSocket); an
        admin console manages who can do what.
      </Lead>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {[
          ["/docs/guide", "User guide", "Admin console and chat pages."],
          ["/docs/api", "API reference", "Every endpoint, frame and error."],
          [
            "/docs/agents",
            "For AI agents",
            "Recipes and a ready system prompt.",
          ],
        ].map(([to, title, text]) => (
          <Link
            key={to}
            to={to!}
            className="rounded-lg border border-slate-200 bg-white p-4 hover:border-indigo-400"
          >
            <p className="font-semibold text-slate-900">{title}</p>
            <p className="mt-1 text-sm text-slate-600">{text}</p>
          </Link>
        ))}
      </div>

      <Section id="concepts" title="Core concepts">
        <Table
          head={["Term", "Meaning"]}
          rows={[
            [
              "Device",
              "A named client: a phone, script, service or agent. It is the identity that sends and reads messages.",
            ],
            [
              "Credential (token)",
              "A revocable, expiring bearer secret that proves a request comes from one device. Shown once at creation. It has scopes and an optional label.",
            ],
            [
              "Scope",
              <>
                What a token may do: <Code>channel:read</Code>,{" "}
                <Code>channel:publish</Code>, <Code>device:read</Code>,{" "}
                <Code>device:write</Code>.
              </>,
            ],
            [
              "Channel",
              <>
                A named place for messages. Type <Code>chat</Code> holds{" "}
                <Code>{'{"text": "..."}'}</Code>; type <Code>json</Code> holds
                any JSON up to a size limit. Only the newest N messages are
                kept.
              </>,
            ],
            [
              "Assignment",
              "An admin gives a device access to a channel. A token can reach only its device's assigned channels (and can be narrowed further). No assignment = no access.",
            ],
            [
              "Admin",
              "A human who signs in to the console (cookie session) to manage the above. Admins can read any channel but cannot publish.",
            ],
          ]}
        />
      </Section>

      <Section id="quickstart" title="Quick start (5 steps)">
        <ol className="list-decimal space-y-2 pl-5">
          <li>
            An admin signs in to the console and registers a <b>device</b>{" "}
            (Devices page).
          </li>
          <li>
            Creates a <b>channel</b> (Channels page), e.g. a chat channel named
            “alerts”.
          </li>
          <li>
            Opens <b>Access</b> and ticks the cell where the device and channel
            meet.
          </li>
          <li>
            Issues a <b>token</b> for the device with{" "}
            <Code>channel:publish</Code> and <Code>channel:read</Code> and
            copies it (it is shown only once).
          </li>
          <li>The device or agent calls the API:</li>
        </ol>
        <Pre label="shell">{`
export HUB=${origin}
export TOKEN='paste-the-token-here'
export CHANNEL='channel-uuid-from-the-console'

# publish
curl -sS -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \\
  -d '{"payload":{"text":"hello"}}' $HUB/api/v1/channels/$CHANNEL/messages

# read the newest 10
curl -sS -H "Authorization: Bearer $TOKEN" "$HUB/api/v1/channels/$CHANNEL/messages?limit=10"
`}</Pre>
        <Callout title="Just want to chat?">
          <p>
            Open{" "}
            <a className="underline" href="/commut-chat">
              /commut-chat
            </a>{" "}
            and sign in with a device name and token, or{" "}
            <a className="underline" href="/commut-chat/new">
              /commut-chat/new
            </a>{" "}
            with any token plus a chat ID. No admin account needed.
          </p>
        </Callout>
      </Section>

      <Section id="machine" title="Machine-readable docs">
        <p>
          AI agents and tools can fetch the whole reference as plain text from{" "}
          <a className="text-indigo-700 underline" href="/llms.txt">
            /llms.txt
          </a>
          . See{" "}
          <Link className="text-indigo-700 underline" to="/docs/agents">
            For AI agents
          </Link>
          .
        </p>
      </Section>
    </>
  );
}
