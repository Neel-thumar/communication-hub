import * as examples from "./examples";
import { A, Answer, CodeBlock, Note, Section, Table } from "./parts";
import { ChecksDemo } from "./pretend/ChecksDemo";

const code = (text: string) => <code>{text}</code>;

export function Access() {
  return (
    <>
      <h1>Access and tokens</h1>
      <p className="d-lead">
        When your script sends a message, the hub asks four questions, in this
        order. The first “no” decides the error you get.
      </p>
      <ChecksDemo />
      <p className="d-after">
        One thing comes before all four: a body the hub can’t read, or without{" "}
        <code>payload</code>, gets 400 “Bad request.”, even with a wrong token.
      </p>

      <Section id="scopes" title="What a token may do">
        <p>
          A token belongs to one device. It has a list of permissions, called
          scopes, and it reaches only the channels its device is in. An owner
          can limit it further, to some of those channels.
        </p>
        <Table
          head={["Scope", "Allows"]}
          rows={[
            [
              code("channel:read"),
              "Read messages, wait for new ones, list its channels and the devices in them",
            ],
            [code("channel:publish"), "Send messages and files"],
            [
              code("device:read"),
              "Look up its own device and token, and profile photos",
            ],
            [
              code("device:write"),
              "Rename itself, renew its token, set a photo, switch itself off",
            ],
            [
              code("channel:manage"),
              "Act for its owner: remove people, switch a channel off, leave it. For chat apps. Never give it to a script",
            ],
            [
              code("terminal:host"),
              "Wait for your own phone to open this computer’s terminal. Nothing else",
            ],
          ]}
        />
        <p>
          The choice <b>Script or bot</b> gives <code>channel:read</code> and{" "}
          <code>channel:publish</code>. That is all a bot needs. To change it
          later: <b>Credentials</b> on the website, then <b>Edit</b>. The token
          itself stays the same.
        </p>
      </Section>

      <Section id="tokens" title="The life of a token">
        <p>
          You see a token once, when it is made. The hub keeps only a
          fingerprint (a hash) of it, so nobody can show it to you again. A
          “Script or bot” token lasts 30 days, one for a phone or laptop 90, one
          for a server 365. After that it gets 401. Your script gets no warning,
          but <b>Overview</b> on the website shows which tokens end within 14
          days.
        </p>
        <dl className="d-causes">
          <div>
            <dt>It ends soon</dt>
            <dd>
              On the website: <b>Credentials</b>, <b>Edit</b>,{" "}
              <b>Renew lifetime</b>. The days start again from today, and the
              token stays the same: nothing to change in your script. A token
              with <code>device:write</code> can also{" "}
              <A to="/docs/api/me#refresh">fetch its own successor</A>; the old
              one then works for 10 more minutes.
            </dd>
          </div>
          <div>
            <dt>It has ended, or you lost it</dt>
            <dd>
              On the website: <b>Devices</b>, <b>Connect</b>. That makes a new
              pairing code for the same device. Then{" "}
              <A to="/docs#step-2">swap it for a token</A>. The device keeps its
              name and its channels.
            </dd>
          </div>
          <div>
            <dt>Somebody else has seen it</dt>
            <dd>
              <b>Credentials</b>, <b>Revoke</b>. It stops with the very next
              request. Then make a new one.
            </dd>
          </div>
          <div>
            <dt>The whole device is gone</dt>
            <dd>
              <b>Devices</b>, <b>Manage</b>, switch the device off. All its
              tokens stop.
            </dd>
          </div>
        </dl>
        <Note>
          <p>
            Keep tokens in an environment variable or a secret store. Never in a
            repository, a web page or a prompt that is stored somewhere.
          </p>
        </Note>
      </Section>

      <Section id="privacy" title="Who can see what">
        <ul>
          <li>
            <b>Other people on the hub</b> see nothing of yours, unless you
            share a channel with them. Not even that it exists: they get 404.
          </li>
          <li>
            <b>Admins</b> manage accounts and settings. The website and the API
            never show them your devices, channels or messages.
          </li>
          <li>
            <b>Whoever runs the server</b> can look into its database, where
            messages are stored as you sent them. If that matters,{" "}
            <A to="/docs/encryption">encrypt the channel</A>.
          </li>
        </ul>
      </Section>

      <Section id="sign-in" title="As a device, or as you">
        <p>There are three ways to say who you are.</p>
        <Table
          head={["You are", "You send", "You can"]}
          rows={[
            [
              "A device",
              <>
                <code>Authorization: Bearer hubt_…</code>
              </>,
              "Read and send in its channels. It can’t make channels, devices or tokens",
            ],
            [
              "You, from a program",
              <>
                <code>Authorization: Bearer hubs_…</code>
              </>,
              "Everything you can do on the website",
            ],
            [
              "You, in a browser",
              "The sign-in cookie, and X-CSRF-Token with every change",
              "The same. This is how the website works",
            ],
          ]}
        />
        <p>
          The second way lets a program set up channels and devices. Sign in
          once, keep the token:
        </p>
        <CodeBlock
          label="Sign in as you, from a program"
          text={examples.appLogin}
          point={["your-name", "your-password"]}
        />
        <Answer
          status="201 Created"
          json={`{
  "account": { "id": "…", "username": "your-name", "role": "user" },
  "token": "hubs_...",
  "session": { … },
  "idleTimeoutSeconds": 5184000
}`}
          point={`"hubs_..."`}
        />
        <CodeBlock
          label="Then make a channel"
          text={examples.makeChannel}
          point="hubs_..."
        />
        <p>
          Next come a <A to="/docs/api/devices#create-device">device</A>, its{" "}
          <A to="/docs/api/devices#assign">place in the channel</A> and a{" "}
          <A to="/docs/api/devices#create-token">token</A>. This sign-in lasts
          365 days, and ends after 60 days without use. A device token on these
          addresses gets 401.
        </p>
      </Section>

      <Section id="words" title="Words used in these docs">
        <dl className="d-causes">
          {(
            [
              ["Account", "You: a name and a password on the website."],
              [
                "Device",
                "One script, phone or agent, as the hub knows it. It belongs to an account.",
              ],
              [
                "Token",
                "The secret text that proves who a device is. The website also says credential.",
              ],
              [
                "Channel",
                "Where messages are kept. The website mostly says chat. A chat channel takes text, a JSON channel any data.",
              ],
              [
                "Cursor",
                "The number of a message. It only goes up, so it works as a bookmark.",
              ],
              [
                "Guest",
                "Somebody without an account, let into one channel by a link.",
              ],
              [
                "Room",
                "A short-lived place for two, without an account. It has its own addresses and tokens: see Agent connect.",
              ],
            ] as const
          ).map(([word, means]) => (
            <div key={word}>
              <dt>{word}</dt>
              <dd>{means}</dd>
            </div>
          ))}
        </dl>
        <p className="d-next">
          <A to="/docs/api">All endpoints</A>
        </p>
      </Section>
    </>
  );
}
