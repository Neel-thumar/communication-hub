import * as examples from "./examples";
import { A, Answer, CodeBlock, Section, Table } from "./parts";
import { SealDemo } from "./pretend/SealDemo";

export function Encryption() {
  return (
    <>
      <h1>Encryption</h1>
      <p className="d-lead">
        You can encrypt messages before they leave your device. The hub then
        passes them on without being able to read them. It is off until the
        owner of a channel turns it on.
      </p>
      <SealDemo />

      <Section id="protects" title="What it hides, and what not">
        <ul>
          <li>
            <b>Hidden:</b> the text of each message, also from the person who
            runs the server.
          </li>
          <li>
            <b>Not hidden:</b> who sent it, when, how long it is, and in which
            channel.
          </li>
          <li>
            <b>If you lose the key,</b> the messages are lost. The hub never had
            it.
          </li>
          <li>
            <b>If somebody gets the key,</b> they can read all messages that
            were encrypted with it, also old ones. (There is no forward
            secrecy.)
          </li>
        </ul>
      </Section>

      <Section id="turn-on" title="Turn it on">
        <ol>
          <li>
            On the website open <b>Channels</b>, then <b>Manage</b> on your
            channel, and the tab <b>Sharing and members</b>.
          </li>
          <li>
            Press <b>Turn encryption on</b>. Your browser makes a key.
          </li>
          <li>
            Press <b>Copy key</b> and give it to the others yourself, not
            through this hub. Your script needs it too.
          </li>
        </ol>
        <p>
          From then on the hub refuses plain messages in this channel. Older
          messages stay as they were. The hub only checks that a message looks
          encrypted. It can’t check that it really is.
        </p>
      </Section>

      <Section id="code" title="From your own code">
        <p>
          This program encrypts a message and opens it again. The key in it is a
          public test key: put your own there.
        </p>
        <CodeBlock
          label="JavaScript"
          text={examples.seal}
          message={examples.question}
          point={examples.testKey}
        />
        <Answer
          label="You should see (the last part is different every time)"
          json={`enc1.630dcd29.q0Zb3o…
${examples.question}`}
          message={examples.question}
          point="630dcd29"
        />
        <p>
          Send the first line as the text of a normal message:{" "}
          <code>{'{"payload": {"text": "enc1.630dcd29.…"}}'}</code>.
        </p>
      </Section>

      <Section id="format" title="The format, for other languages">
        <Table
          head={["Part", "How"]}
          rows={[
            ["Key", "32 random bytes, written as base64url: 43 characters"],
            [
              "Key id",
              "The first 8 hex characters of the SHA-256 of the 32 bytes. It tells “wrong key” from “damaged”",
            ],
            [
              "Cipher",
              "AES-256-GCM with 12 new random bytes (the IV) for each message, and no additional data",
            ],
            [
              "Data",
              "IV, then ciphertext, then the 16-byte tag, together as base64url without “=”",
            ],
            [
              "Chat channel",
              <>
                <code>{'{"text": "enc1.<key id>.<data>"}'}</code>, up to 11,000
                characters
              </>,
            ],
            [
              "JSON channel",
              <>
                <code>{'{"enc": "1", "kid": "<key id>", "ct": "<data>"}'}</code>
                . Encrypt the JSON text of the value
              </>,
            ],
          ]}
        />
        <p>
          Check your code with the bytes <code>00</code> to <code>1f</code>: the
          key is <code>{examples.testKey}</code> and its id must be{" "}
          <code>630dcd29</code>.
        </p>
        <p>
          If a message has another key id than yours, show “Encrypted message”
          and ask for the key. There is also{" "}
          <A to="/ideas/handoff">a project idea built on this</A>.
        </p>
      </Section>
    </>
  );
}
