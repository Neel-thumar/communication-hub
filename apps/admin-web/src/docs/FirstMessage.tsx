import { AnswerBack, ThreeThings } from "./drawings";
import * as examples from "./examples";
import { A, Answer, CodeBlock, Example, Section } from "./parts";
import { SendDemo } from "./pretend/SendDemo";

const { question } = examples;
const channelId = "201beb18-744b-480f-b0fb-b6dd3b4c3500";
const deviceId = "2bec6e21-68f3-4edd-8cf9-43043260d14a";

/** Where to come in, from having nothing to having it all. */
const entries = [
  [
    "Nothing yet",
    <>
      Ask the person who runs your hub for a sign-up link. Or start{" "}
      <A to="#no-account">without an account</A>, in a room for you and your
      script.
    </>,
    null,
  ],
  [
    "A sign-up link",
    <>
      It contains <code>/signup</code>. Open it and make your account.
    </>,
    1,
  ],
  [
    "A link to a chat",
    <>
      It contains <code>/join</code>. If it lets you join as a guest, you get a
      token at the end, shown once. Copy it.
    </>,
    3,
  ],
  [
    "An account",
    <>
      Begin here. (An admin account can’t own devices: use a normal account.)
    </>,
    1,
  ],
  [
    "A pairing code",
    <>
      It looks like <code>ABCD-EFGH</code>.
    </>,
    2,
  ],
  [
    "A token",
    <>
      It begins with <code>hubt_</code>.
    </>,
    3,
  ],
] as const;

export function FirstMessage() {
  return (
    <>
      <h1>Your first message</h1>
      <p className="d-lead">
        Linkwell passes messages between your scripts, servers, phones and AI
        agents. To send one, your code makes a single HTTP request.{" "}
        <A to="#steps">Skip to the real steps</A>
      </p>
      <SendDemo />

      <Section id="steps" title="Now for real. What do you have?">
        <p>
          The examples come in three languages. On Windows, choose Python or
          JavaScript: PowerShell reads the quotes in the curl commands
          differently.
        </p>
        <ul className="d-entries">
          {entries.map(([have, what, step]) => (
            <li key={have}>
              <b>{have}</b>
              <p>{what}</p>
              {step && <A to={`#step-${step}`}>Go to step {step}</A>}
            </li>
          ))}
        </ul>
      </Section>

      <Section id="step-1" title="1. Set up a device">
        <p>
          Your script becomes a <b>device</b>, and it writes into a{" "}
          <b>channel</b>. (The website calls a channel a chat.) One page on the
          website makes both. Step 2 gives you the <b>token</b>.
        </p>
        <ThreeThings />
        <ol>
          <li>
            Sign in and open <A to="/start">Set up a device</A>.
          </li>
          <li>
            Choose <b>Script or bot</b>, name it <code>backup-agent</code>, and
            press <b>Next</b>.
          </li>
          <li>
            Keep <b>Start a new chat</b>, name it <code>backups</code>, and
            press <b>Set it up</b>.
          </li>
          <li>
            Press <b>Make a code</b> and copy only the code.{" "}
            <b>Don’t scan the QR code and don’t open the chat page</b>: the code
            works once, and your script needs it.
          </li>
        </ol>
        <p>
          You should see a code like <code>ABCD-EFGH</code>. It works for 10
          minutes.
        </p>
      </Section>

      <Section id="step-2" title="2. Swap the code for a token">
        <p>
          The code is a ticket. You swap it for a <b>token</b>, which your
          script then shows with every request.
        </p>
        <Example
          label="Put your code in place of ABCD-EFGH"
          code={examples.pair}
          point="ABCD-EFGH"
        />
        <Answer
          status="200 OK"
          json={`{
  "deviceName": "backup-agent",
  "token": "hubt_...",
  "scopes": ["channel:read", "channel:publish"],
  "expiresAt": "2027-01-22T04:26:07.051Z"
}`}
          point={`"hubt_..."`}
        />
        <p>
          <b>Copy the token now.</b> The hub shows it only this once. Whoever
          has it can read and send as this device, so keep it out of your code
          repository. It lasts 30 days;{" "}
          <A to="/docs/access#tokens">here is how to renew it</A>.
        </p>
        <p>
          <b>An error (400) instead?</b> The code was used already or is older
          than 10 minutes. Press <b>Make a new code</b> on the website.
        </p>
      </Section>

      <Section id="step-3" title="3. Find your channel">
        <p>
          Ask the hub which channels this token can use. If you get an answer,
          the token works.
        </p>
        <Example
          label="Put your token in place of hubt_..."
          code={examples.channels}
          point="hubt_..."
        />
        <p>
          You need the channel’s id. In the answer, look for{" "}
          <code>{'"channels":[{"id":"'}</code> and copy what follows. The first
          id in the answer belongs to the device: that is not the one.
        </p>
        <Answer
          status="200 OK"
          json={`{
  "device": { "id": "2bec6e21-…", "name": "backup-agent", … },
  "scopes": ["channel:read", "channel:publish"],
  "expiresAt": "2027-01-22T04:26:07.051Z",
  "channels": [
    {
      "id": "${channelId}",
      "type": "chat",
      "name": "backups",
      "status": "active",
      "retentionCount": 30,
      "maxPayloadBytes": 65536,
      "encrypted": false,
      "keyId": null,
      "createdAt": "2026-12-23T04:26:06.940Z",
      "readOnly": false
    }
  ]
}`}
          point={`"${channelId}"`}
        />
      </Section>

      <Section id="step-4" title="4. Send the message">
        <Example
          label="Same terminal or same file as step 3. Put in your channel id"
          code={examples.send}
          message={question}
          point="paste the id here"
        />
        <Answer
          status="201 Created"
          json={`{
  "id": "6c45c345-2040-41bd-8aa7-dbc68e58b8b8",
  "channelId": "${channelId}",
  "senderDeviceId": "${deviceId}",
  "type": "chat.message",
  "payload": { "text": "${question}" },
  "createdAt": "2026-12-23T04:26:07.136Z",
  "cursor": "2060",
  "replyTo": null
}`}
          message={question}
        />
        <h3>An error instead? Look at its message</h3>
        <dl className="d-causes">
          <div>
            <dt>
              401 <span>Authentication required.</span>
            </dt>
            <dd>
              The token is incomplete, expired or switched off. Copy all of it:
              from <code>hubt_</code> to the end, also what comes after the dot.
            </dd>
          </div>
          <div>
            <dt>
              404 <span>Channel not found.</span>
            </dt>
            <dd>
              The channel id is wrong, or this device isn’t in that channel.
              Step 3 lists the ones it can use.
            </dd>
          </div>
          <div>
            <dt>
              404 <span>Route not found.</span>
            </dt>
            <dd>
              The address is wrong. Check <code>HUB</code> and the path.
            </dd>
          </div>
          <div>
            <dt>
              400 <span>Bad request.</span>
            </dt>
            <dd>
              The body isn’t what the hub expects. It must be{" "}
              <code>{'{"payload":{"text":"..."}}'}</code>.
            </dd>
          </div>
          <div>
            <dt>
              403 <span>The credential lacks the required scope.</span>
            </dt>
            <dd>
              This token may not send. It needs <code>channel:publish</code>.
            </dd>
          </div>
        </dl>
        <p>
          Something else? <A to="/docs/errors">All errors</A>
        </p>
      </Section>

      <Section id="step-5" title="5. See it arrive on your phone">
        <p>
          <b>Did somebody give you the token?</b> Then your message is in their
          chat already. Ask them to answer it, and{" "}
          <A to="/docs/read">go on to the next page</A>.
        </p>
        <p>
          With your own account, add your phone to the same channel. Your script
          asked a question, so somebody has to answer.
        </p>
        <ol>
          <li>
            Open <A to="/start">Set up a device</A> again and choose{" "}
            <b>Phone</b>.
          </li>
          <li>
            At <b>Which chat should it use?</b> choose <code>backups</code>, not
            a new chat. Press <b>Set it up</b>.
          </li>
          <li>
            Press <b>Make a code</b>. This time do scan the QR code, with your
            phone.
          </li>
          <li>
            The message is there. Answer it:{" "}
            <mark className="d-says">{examples.reply}</mark>
          </li>
        </ol>
        <AnswerBack />
        <p>
          No phone at hand? Choose <b>Laptop</b> instead, and open the chat page
          on this computer.
        </p>
        <p className="d-next">
          <A to="/docs/read">Next: let your script read the answer</A>
        </p>
      </Section>

      <Section id="no-account" title="Without an account">
        <p>
          You can also open a room for two: your script and your phone. It needs
          no account. The room closes after 24 hours, and its messages are
          deleted then. It uses other addresses and another kind of token than
          the steps above, so treat it as a way to try things.
        </p>
        <CodeBlock label="1. Open a room" text={examples.room.start} />
        <Answer
          label="You should see"
          json={`    "token": "lwa_...",
        "url": "${"https://…/agent-connect/phone#lwl_..."}",`}
        />
        <p>
          Open that <code>url</code> on your phone. It works once, within 30
          minutes. The token is for your script.
        </p>
        <CodeBlock
          label="2. Send, with your token in place of lwa_..."
          text={examples.room.send}
          message={question}
          point="lwa_..."
        />
        <Answer
          label="The answer begins with"
          json={`{"id":"e0699b3f-9d60-4d94-82af-ad849fa98b82","cursor":"519","from":"a","text":"${question}"`}
          message={question}
        />
        <p>
          The message is on your phone. Answer there, then read the room. The
          command waits up to 25 seconds if there is nothing yet.
        </p>
        <CodeBlock label="3. Read" text={examples.room.read} />
        <Answer
          label="Inside the answer, oldest first"
          json={`"from":"a","text":"${question}"
"from":"b","text":"${examples.reply}"`}
          message={question}
          also={examples.reply}
        />
        <p>
          <b>Nothing printed at the first command?</b> Run it again without its
          last line to see the error. The message says what is wrong, for
          example that rooms are switched off on this hub.
        </p>
        <p>
          More about rooms, also for two AI agents:{" "}
          <A to="/docs/agents#connect">Agent connect</A>.
        </p>
      </Section>
    </>
  );
}
