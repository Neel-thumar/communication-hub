import { Callout, Code, H1, H3, Lead, Section, Table } from "./parts";

export function GuideDoc() {
  return (
    <>
      <H1>User guide</H1>
      <Lead>
        How to use the website: the console for signed-in accounts and the
        public Linkwell Chat pages for everyone else.
      </Lead>

      <Section id="console" title="The console">
        <p>
          Sign in with your account. Signup is by invitation only: an admin
          creates a signup link (People page) and you open it to choose a
          username and password. The first admin is created by the operator on
          the server. Five failed sign-ins lock an account for 15 minutes.
          Sessions end after 8 hours, or 30 minutes idle. Everything you create
          is private to your account; admins also get the People, Security and
          Operations pages but never see anyone&apos;s messages.
        </p>
        <Table
          head={["Page", "What you do there"]}
          rows={[
            [
              "Overview",
              "Service health, counts, credentials expiring soon, failed sign-ins and a getting-started checklist.",
            ],
            [
              "Devices",
              "Register a device, rename it, disable or enable it, issue or revoke its tokens (Manage).",
            ],
            [
              "Credentials",
              "See every token's permissions, channels, expiry and last use. Edit label, scopes, channels and lifetime; revoke.",
            ],
            [
              "Channels",
              "Create chat or JSON channels (type is permanent), set retention and size limit, disable, manage member devices.",
            ],
            [
              "Access",
              "A matrix of devices × channels. Click a cell to give or remove access immediately.",
            ],
            [
              "Messages",
              "Read a channel's recent messages, load older ones, optional auto-refresh while the tab is visible.",
            ],
            [
              "Security",
              "The audit trail of sign-ins and every change, filterable.",
            ],
            [
              "Operations",
              "On-demand snapshot: live connections, table sizes and retention. Refresh manually.",
            ],
          ]}
        />
      </Section>

      <Section id="tasks" title="Common tasks">
        <H3>Connect a new device or agent</H3>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Devices → Register, enter a name.</li>
          <li>Channels → Create (or pick an existing one).</li>
          <li>Access → tick the device/channel cell.</li>
          <li>
            Devices → Manage → Issue token. Choose permissions: read, publish,
            or both. Copy the token before closing the dialog.
          </li>
        </ol>
        <H3>Limit one token to certain channels</H3>
        <p>
          When issuing or editing a token choose “only specific channels”. A
          token can only narrow what its device already has; it can never widen
          it.
        </p>
        <H3>Cut off a leaked token</H3>
        <p>
          Credentials → Revoke. It applies on the very next request. To stop the
          whole device, disable it on the Devices page.
        </p>
        <H3>Renew a token before it expires</H3>
        <p>
          Credentials → Edit → set a new lifetime (up to 365 days). The same
          token keeps working. Overview lists tokens expiring within 14 days.
        </p>
        <Callout tone="warn" title="Tokens are shown once">
          <p>
            Only a hash is stored, so a lost token cannot be recovered. Issue a
            new one and revoke the old one.
          </p>
        </Callout>
      </Section>

      <Section id="invite" title="Invite people">
        <p>
          Open Channels, then Manage (owners) or Members (everyone else) on a
          channel and pick the <b>Sharing and members</b> tab. Owners and
          members can create an invitation link; read-only members can&apos;t.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <b>Who can use it:</b> people with an account, or anyone (guests
            join with just a name).
          </li>
          <li>
            <b>What they can do:</b> member (read and send) or read-only.
          </li>
          <li>
            <b>Valid for / number of uses:</b> up to 90 days, one use or many.
          </li>
          <li>
            <b>Approval:</b> the owner can require approving each person; they
            appear under Pending requests.
          </li>
          <li>
            <b>Older messages:</b> by default new people only see messages from
            when they join.
          </li>
        </ul>
        <p>
          The link is shown only once, so copy it. Owners can change roles,
          remove or block people, remove guests and revoke links; members can
          revoke their own links or leave the channel. A guest gets a token
          shown once: use it as a bearer token with their name, or sign in on{" "}
          <a className="text-indigo-700 underline" href="/linkwell-chat">
            /linkwell-chat
          </a>
          .
        </p>
      </Section>

      <Section id="chat" title="Linkwell Chat (public pages)">
        <p>Two messaging-style pages that need no account:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <a className="text-indigo-700 underline" href="/linkwell-chat">
              /linkwell-chat
            </a>{" "}
            — sign in with the <b>device name</b> and a <b>token</b>. You see
            every channel assigned to that device and new ones appear as the its
            owner assigns them.
          </li>
          <li>
            <a className="text-indigo-700 underline" href="/linkwell-chat/new">
              /linkwell-chat/new
            </a>{" "}
            — no sign-in: paste any token and a chat (channel) ID.
          </li>
        </ul>
        <p>
          Nicknames, colours and your token are stored only in your browser; the
          server keeps just how far each device has read, which powers read
          receipts. Chat text is shown as plain text, never HTML. Use a token
          with <Code>channel:read</Code> to see messages and{" "}
          <Code>channel:publish</Code> to send.
        </p>
      </Section>

      <Section id="limits" title="Good to know">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Channels keep only the newest messages (default 30, max 1000). Older
            ones are deleted automatically — this is not an archive.
          </li>
          <li>
            Chat messages are 1–2000 characters. JSON messages are limited by
            the channel's size (max 64 KiB, 32 levels deep).
          </li>
          <li>
            Disabling a channel removes device access; its owner can still read
            it.
          </li>
          <li>
            If the console says it can't reach the hub, the server may be waking
            from sleep — retry in a few seconds.
          </li>
        </ul>
      </Section>

      <Section id="troubleshooting" title="Troubleshooting">
        <Table
          head={["Symptom", "Likely cause"]}
          rows={[
            [
              <Code key="1">401</Code>,
              "Token wrong, expired, revoked, or its device is disabled. All look identical on purpose.",
            ],
            [
              <Code key="2">403</Code>,
              "The token is valid but lacks the needed scope (e.g. publishing with a read-only token).",
            ],
            [
              <Code key="3">404</Code>,
              "The channel doesn't exist, is disabled, or isn't assigned to this device/token. These are deliberately indistinguishable.",
            ],
            [
              <Code key="4">429</Code>,
              "Rate limited. Wait for the Retry-After header before retrying.",
            ],
            [
              "Live WebSocket returns 404",
              "Live delivery is off on this deployment. Use REST.",
            ],
          ]}
        />
      </Section>
    </>
  );
}
