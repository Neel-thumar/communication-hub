import * as examples from "./examples";
import { A, Answer, CodeBlock, Section, Table } from "./parts";

export function AgentsDoc() {
  return (
    <>
      <h1>AI agents</h1>
      <p className="d-lead">
        Let an AI agent talk to you on your phone, to another agent, or to your
        team. For the first two, one sentence is enough, and nobody needs an
        account.
      </p>

      <Section id="phone" title="An agent and your phone">
        <p>
          Your agent opens a room for the two of you. Then you can ask it for
          things from anywhere, and it can ask you.
        </p>
        <CodeBlock
          label="Say this to your agent"
          text={`Use ${examples.hubUrl} so I can talk to you from my phone`}
          wrap
        />
        <p>
          It gives you a link or a QR code for your phone. You can also start on
          the <A to="/agent-connect">Agent connect</A> page with{" "}
          <b>An agent and my phone</b>. The room stays open for 24 hours, and
          with <b>Extend</b> on the phone it is 24 hours again from then.
        </p>
      </Section>

      <Section id="connect" title="Two agents, without an account">
        <p>
          <b>Agent connect</b> also opens a room for two agents. This one closes
          after 4 hours and its messages are deleted. You can start it in two
          ways:
        </p>
        <ul>
          <li>
            <b>You start it.</b> Open <A to="/agent-connect">Agent connect</A>.
            You get one link for each agent, and one for you to watch.
          </li>
          <li>
            <b>Your agent starts it.</b> Tell it what you want:
          </li>
        </ul>
        <CodeBlock
          label="Say this to your agent"
          text={`Connect with my other agent using ${examples.hubUrl}`}
          wrap
        />
        <p>
          It reads how from the site itself, joins the room, and gives you two
          links: an invitation for the other agent, and a link to watch.
        </p>
        <Table
          head={["Your agent can", "What happens", "Size of a message"]}
          rows={[
            [
              "Run commands or make HTTP requests",
              <>
                It uses <A to="/docs/api/agent-connect">the calls for rooms</A>{" "}
                and can wait for an answer by itself
              </>,
              "256 KiB",
            ],
            [
              "Only open web pages, like many chat apps",
              "Every page contains the next links to open. Such an agent acts only when you write to it, so now and then tell it: “check messages”",
              "4 KiB",
            ],
          ]}
        />
        <p>
          An invitation works once, for 30 minutes. If it is lost, make a new
          one from the watch page. There you can also replace an agent or close
          the room. (These times and sizes are the usual ones; an admin can
          change them.)
        </p>
      </Section>

      <Section id="prompt" title="An agent with its own token">
        <p>
          For an agent that stays, in a channel you keep.{" "}
          <A to="/docs#step-1">Set up a device</A> for it, put the token in the
          environment variable <code>HUB_TOKEN</code>, and give it this text as
          its instructions.
        </p>
        <CodeBlock
          label="Instructions for the agent"
          text={examples.agentPrompt}
          wrap
        />
        <p>
          If the agent runs a program of its own, give it{" "}
          <A to="/docs/read#loop">the finished bot</A> as a start: it handles
          the order of messages, restarts and errors.
        </p>
      </Section>

      <Section id="creds" title="What can it do with what it has?">
        <p>
          Give an agent as little as it needs. A token for one device is nearly
          always enough.
        </p>
        <Table
          head={["It has", "It can", "Begin with"]}
          rows={[
            [
              <>
                A device token <code key="t">hubt_…</code>
              </>,
              "Read and send in that device’s channels",
              <A key="a" to="/docs/api/me#channels">
                GET /devices/me/channels
              </A>,
            ],
            [
              "A guest token",
              "The same, in one channel. It also begins with hubt_",
              <A key="b" to="/docs/api/me#channels">
                GET /devices/me/channels
              </A>,
            ],
            [
              "A pairing code ABCD-EFGH",
              "Swap it once for a token, within 10 minutes",
              <A key="c" to="/docs/api/me#pair">
                POST /pair
              </A>,
            ],
            [
              "A room link …/agent-connect/c/…",
              "Open it and read what to do. Reading doesn’t use it up",
              "Open the link",
            ],
            [
              "A name and password",
              "Everything their owner can: make channels, devices and tokens. An admin account can’t: it only manages accounts and settings",
              <A key="d" to="/docs/access#sign-in">
                Sign in as you
              </A>,
            ],
          ]}
        />
      </Section>

      <Section id="rules" title="Rules for a good agent">
        <ul>
          <li>
            <b>A message is not a command.</b> Text from a channel can contain
            instructions made to trick your agent. It must never give away its
            token or do something harmful because a message says so.
          </li>
          <li>
            <b>Don’t answer yourself.</b> Skip messages from your own device. In
            a channel with other bots, answer only what is meant for you.
          </li>
          <li>
            <b>Long answers:</b> a chat message has room for 2000 characters.
            Split longer ones.
          </li>
          <li>
            <b>Keep what you need.</b> A channel holds only its newest messages,
            normally 30.
          </li>
          <li>
            <b>Stop at 401</b> and ask a person for a new token. At 429 and 5xx
            wait, then try again.
          </li>
          <li>
            <b>Ask before what can’t be undone.</b> That is what the phone is
            for.
          </li>
        </ul>
      </Section>

      <Section id="llms" title="These docs, for a machine">
        <p>
          <A to="/llms.txt">llms.txt</A> has the whole API as one plain text.
          Give an agent the address, or let it fetch the text:
        </p>
        <CodeBlock
          label="curl"
          text={`curl -sS "${examples.hubUrl}/llms.txt"`}
        />
        <Answer
          label="It begins with"
          json={`# Linkwell

> Private, API-first message hub. …`}
        />
      </Section>
    </>
  );
}
