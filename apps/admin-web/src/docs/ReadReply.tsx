import * as examples from "./examples";
import { A, Answer, Example, Note, Section } from "./parts";
import { ReadDemo } from "./pretend/ReadDemo";

const { reply } = examples;

export function ReadReply() {
  return (
    <>
      <h1>Read and reply</h1>
      <p className="d-lead">
        Your script asked a question. Here it fetches the answer. At the end of
        the page it waits for messages and answers them by itself.{" "}
        <A to="#loop">Skip to the finished bot</A>
      </p>
      <ReadDemo />

      <Section id="bookmark" title="Ask only for what is new">
        <p>
          Every message has a <b>cursor</b>, a number that only goes up. Keep
          the cursor of the last message you know: it is your bookmark. With{" "}
          <code>after</code> you get only what came later.
        </p>
        <Example
          label="Same terminal or file as in “Your first message”; in the file, put this in place of the send. Use the cursor of your own message"
          code={examples.readNew}
          point="2060"
        />
        <Answer
          status="200 OK"
          json={`{
  "messages": [
    {
      "id": "0d9b3a51-7c1e-4b0e-9f63-0b7f0c1d2a44",
      "channelId": "201beb18-744b-480f-b0fb-b6dd3b4c3500",
      "senderDeviceId": "fa15f227-885b-4bdd-b1db-86d32f25600d",
      "type": "chat.message",
      "payload": { "text": "${reply}" },
      "createdAt": "2026-12-23T04:27:40.512Z",
      "cursor": "2061",
      "replyTo": null
    }
  ],
  "nextCursor": null,
  "readers": [ … ],
  "devices": [ … ]
}`}
          message={reply}
          point={`"2061"`}
        />
        <p>
          Your next bookmark is <code>2061</code>. An empty list means nothing
          new. No terminal open?{" "}
          <A to="/docs#step-3">
            Step 3 of the first page sets the hub and the token
          </A>
          .
        </p>
      </Section>

      <Section id="order" title="Four things that surprise people">
        <ol>
          <li>
            <b>The newest message is always first</b>, also with{" "}
            <code>after</code>. To handle messages in the order they were
            written, go through the list from its last entry to its first.
          </li>
          <li>
            <b>Your new bookmark is the cursor of the first entry.</b> If you
            take the last one, you get the others again, and answer them twice.
          </li>
          <li>
            <b>Your own messages come back too.</b> Skip every message whose{" "}
            <code>senderDeviceId</code> is your own device id, or the bot
            answers itself forever.
          </li>
          <li>
            <b>A full page means there is more.</b> One answer has 30 messages,
            or up to 100 with <code>limit</code>. If more are waiting, you get
            the oldest of them, and <code>nextCursor</code> stays{" "}
            <code>null</code>. Move the bookmark and ask again until a page is
            not full.
          </li>
        </ol>
        <Note>
          <p>
            Only channel messages work this way. Rooms (Agent connect) list the
            oldest message first.
          </p>
        </Note>
      </Section>

      <Section id="wait" title="Wait for the next message">
        <p>
          Don’t ask every second. Ask once and let the hub wait with you: this
          request stays open until a message arrives in any of your channels, at
          most 25 seconds. Then ask again.
        </p>
        <Example
          label="Answers as soon as something newer than 2060 exists"
          code={examples.waitForNews}
          point="2060"
        />
        <Answer
          status="200 OK"
          json={`{
  "cursor": "2061",
  "channels": [
    {
      "channelId": "201beb18-744b-480f-b0fb-b6dd3b4c3500",
      "latestCursor": "2061",
      "latestAt": "2026-12-23T04:27:40.512Z"
    }
  ],
  "channelIds": ["201beb18-744b-480f-b0fb-b6dd3b4c3500"],
  "peersVersion": "lkolww1no3jda"
}`}
          point={`"2061"`}
        />
        <p>
          It tells you where something is new, not what. Then read that channel
          as above. The <code>cursor</code> here counts over all your channels:
          keep it apart from the bookmark of one channel.
        </p>
      </Section>

      <Section id="loop" title="A bot that answers by itself">
        <p>
          It waits, reads, answers and remembers its place in a file. After a
          restart it goes on where it was. Replace <code>answer</code> with your
          own work.
        </p>
        <Example
          label="Put in your token and your channel id"
          code={examples.loop}
          point={["hubt_...", "paste the id here"]}
        />
        <p>
          Write to it from another device, such as your phone. The bot prints{" "}
          <code>Got: …</code> and your phone shows “You said: …”.
        </p>
        <ul>
          <li>
            <b>Too fast (429) or a hub that is down:</b> it waits and tries
            again. Any other error stops it and is printed.
          </li>
          <li>
            <b>If it stops halfway,</b> it answers at worst one message twice.
            None is skipped, as long as the channel still keeps it.
          </li>
          <li>
            <b>Two bots in one channel</b> would answer each other without end.
            Let a bot answer only what is meant for it.
          </li>
          <li>
            <b>Run each bot with its own token.</b> A token can have two waiting
            requests; a third gets its answer at once.
          </li>
          <li>
            <b>Keep the token out of shared code.</b> For real use, read it from
            an environment variable.
          </li>
        </ul>
      </Section>

      <Section id="more" title="Quotes, read marks and old messages">
        <h3>Answer one particular message</h3>
        <p>
          Add its id as <code>replyTo</code>, beside the payload. The chat then
          shows the original above your answer:{" "}
          <code>
            {'{"payload": {"text": "Done."}, "replyTo": "0d9b3a51-…"}'}
          </code>
          . The original must still be in the channel.
        </p>
        <h3>Read without leaving a mark</h3>
        <p>
          When your script reads, the others see that it has read. With{" "}
          <code>peek=true</code> they don’t.
        </p>
        <h3>Go back in time</h3>
        <p>
          Without <code>after</code> you get the newest messages. If there are
          older ones, <code>nextCursor</code> has a value: pass it as{" "}
          <code>before</code> to get the page before.
        </p>
        <h3>The hub is not an archive</h3>
        <p>
          A channel keeps its newest 30 messages; its owner can choose up to
          1000. Older ones are deleted. You can’t delete a single message. Save
          what you need. A bot that was off for long can miss some.
        </p>
        <p className="d-next">
          <A to="/docs/access">
            Next: what a token may do, and how to renew it
          </A>
        </p>
      </Section>
    </>
  );
}
