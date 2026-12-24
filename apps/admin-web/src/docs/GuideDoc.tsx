import { A, Note, Section, Table } from "./parts";

export function GuideDoc() {
  return (
    <>
      <h1>Using the website</h1>
      <p className="d-lead">
        Everything you can do without code: add a device, share a channel, read
        along, and look after your tokens.
      </p>

      <Section id="account" title="Get an account">
        <p>
          On <A to="/login">the sign-in page</A>, press{" "}
          <b>Continue with Google</b> and choose a username. That is all: no
          invitation, no password. Linkwell keeps Google’s number for you, not
          your email address.
        </p>
        <p>
          No Google button? Then this hub has it switched off, and you need an
          invitation link from somebody who runs it. With one, you choose a
          username and a password.
        </p>
      </Section>

      <Section id="tasks" title="I want to…">
        <h3>Add a phone, a laptop or a script</h3>
        <p>
          <A to="/start">Set up a device</A> does it on one page: it makes the
          device, puts it in a channel, and gives you a code. On a phone, scan
          the QR code. For a script,{" "}
          <A to="/docs#step-1">copy the code instead</A>.
        </p>
        <h3>Connect a device again</h3>
        <p>
          <b>Devices</b>, then <b>Connect</b> beside the device. You get a new
          code. The device keeps its name and channels.
        </p>
        <h3>Give a device another channel</h3>
        <p>
          <b>Access</b> shows all devices and channels as a grid. Click a box:
          it counts at once.
        </p>
        <h3>Keep a token alive</h3>
        <p>
          <b>Overview</b> shows which tokens end within 14 days. Open{" "}
          <b>Credentials</b>, <b>Edit</b>, <b>Renew lifetime</b>. The token
          stays the same.
        </p>
        <h3>Stop a token, or a whole device</h3>
        <p>
          <b>Credentials</b>, <b>Revoke</b> stops one token. <b>Devices</b>,{" "}
          <b>Manage</b>, <b>Disable device</b> stops all of its tokens. Both
          work from the next request on.
        </p>
        <h3>Keep more messages</h3>
        <p>
          <b>Channels</b>, <b>Manage</b>, <b>Messages to keep</b>: up to 1000.
          If you choose fewer, the older ones are deleted.
        </p>
      </Section>

      <Section id="invite" title="Invite people to a channel">
        <ol>
          <li>
            Open <b>Channels</b>, then <b>Manage</b> (or <b>Members</b>, if the
            channel isn’t yours) and the tab <b>Sharing and members</b>.
          </li>
          <li>
            Choose what the link allows, and press <b>Create invitation link</b>
            .
          </li>
          <li>Copy the link now. It is shown only once.</li>
        </ol>
        <Table
          head={["Choice", "What it means"]}
          rows={[
            [
              "Who can use the link",
              "Only people with an account, or anyone. Guests just give a name",
            ],
            ["What they can do", "Read and send, or only read"],
            [
              "Valid for, Number of uses",
              "7 days and one use, if you don’t change it",
            ],
            [
              "Approval",
              "You can decide about each person. They wait under the pending requests",
            ],
            [
              "Older messages",
              "New people see only what comes after they join, unless you allow more",
            ],
          ]}
        />
        <p>
          The owner can change roles, remove or block people and stop links.
          Members can stop their own links, and leave. A guest who joins gets a
          token, also shown only once. It works in the chat and in{" "}
          <A to="/docs#step-3">a script</A>.
        </p>
      </Section>

      <Section id="chat" title="The chat page">
        <p>
          <A to="/linkwell-chat">Linkwell Chat</A> is for writing and reading.
          It needs no account: you sign in with a code, or with the name of a
          device and its token. You see every channel of that device.
        </p>
        <p>
          Have only a token and the id of a channel?{" "}
          <A to="/linkwell-chat/new">Open that one chat</A>.
        </p>
        <Note>
          <p>
            Your token, nicknames and colours stay in your browser. On a
            computer you share, sign out when you are done.
          </p>
        </Note>
      </Section>

      <Section id="app" title="The Android app">
        <p>
          <A to="/#mobile-app">Download it from the home page</A>, then sign in
          with your account or with Google. Or scan a code from{" "}
          <A to="/start">Set up a device</A>.
        </p>
        <Table
          head={["In the app", "Good to know"]}
          rows={[
            [
              "Chats between phones",
              "End-to-end encrypted. One phone shows a QR code, the other scans it",
            ],
            [
              "Voice and video calls",
              "Between two phones in a direct chat, straight from phone to phone. On some networks that fails, and the app says so",
            ],
            [
              "Notifications",
              "They say “New message”, never who or what. You can mute a chat",
            ],
            [
              "Photos, voice notes and files",
              "Encrypted before they leave the phone",
            ],
          ]}
        />
        <Note>
          <p>
            Your script writes to a JSON channel and the phone stays silent? Add{" "}
            <code>&quot;notify&quot;: true</code> to the message. Chat channels
            notify by themselves.
          </p>
        </Note>
      </Section>

      <Section id="console" title="What is where">
        <Table
          head={["Page", "What it is for"]}
          rows={[
            ["Overview", "Is everything fine? Which tokens end soon?"],
            ["Set up a device", "The quick way to a new device or script"],
            ["Devices", "Rename them, connect them, switch them off"],
            [
              "Channels",
              "Make them, share them, encrypt them. Chat takes text, JSON takes data; this can’t be changed later",
            ],
            ["Credentials", "All tokens: what they may do and until when"],
            ["Access", "Which device is in which channel"],
            [
              "Messages",
              "Look into a channel. You can’t write here: use the chat",
            ],
          ]}
        />
        <p>
          <b>Credentials</b>, <b>Access</b> and <b>Messages</b> are under{" "}
          <b>Advanced</b>. You are signed out after 8 hours, or after 30 minutes
          without use. Five wrong passwords lock the account for 15 minutes.
        </p>
      </Section>

      <Section id="admin" title="For admins">
        <p>
          An admin account looks after the hub. It has no devices or channels of
          its own and can’t see those of others, so use a second, normal account
          for messages.
        </p>
        <Table
          head={["Page", "What it is for"]}
          rows={[
            ["Dashboard", "How much the hub is used"],
            [
              "Users",
              "Create an invitation for a new account, set limits, make a password reset link, disable or delete an account",
            ],
            [
              "Settings",
              "Switch features on and off, read-only mode, a notice for everybody",
            ],
            ["Audit trail", "Who signed in and what was changed"],
            ["System", "Connections and database, as a snapshot"],
          ]}
        />
      </Section>
    </>
  );
}
