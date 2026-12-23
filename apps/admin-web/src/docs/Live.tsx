import { liveCodes, liveErrors } from "./errors";
import * as examples from "./examples";
import { A, Answer, CodeBlock, Section, Table } from "./parts";
import { WaitDemo } from "./pretend/WaitDemo";

export function Live() {
  return (
    <>
      <h1>Live (WebSocket)</h1>
      <p className="d-lead">
        Over a WebSocket the hub sends you each message the moment it arrives.
        Most scripts don’t need it: a{" "}
        <A to="/docs/read#wait">waiting request</A> is just as quick.
      </p>
      <WaitDemo />

      <Section id="when" title="Do you need it?">
        <p>
          Yes, if you follow several busy channels or send many messages: one
          open connection does it all. For one bot that answers now and then,
          take <A to="/docs/read#loop">the bot with waiting requests</A>. It
          works on every hub.
        </p>
        <p>
          The person who runs the hub has to switch the live connection on. Ask
          first:
        </p>
        <CodeBlock
          label="No token needed"
          text={`curl -sS "${examples.hubUrl}/api/v1/capabilities"`}
        />
        <Answer
          label="Look for"
          json={`"liveWebSocket":true`}
          point={`"liveWebSocket":true`}
        />
        <p>
          It is made for programs, not for web pages: the hub refuses every
          connection that comes from a page in a browser. The hub also never
          calls an address of yours: there are no webhooks. Your program always
          connects first.
        </p>
      </Section>

      <Section id="connect" title="A client that stays connected">
        <p>
          Put your token and channel id in, and run it. It prints each message.
          When the connection breaks, it connects again and gets what it missed.
        </p>
        <CodeBlock
          label="JavaScript"
          text={examples.live}
          point={["hubt_...", "paste the id here"]}
        />
        <p>
          The first time, without a bookmark, you get only messages that arrive
          from now on. Your own messages come back here too: skip those whose{" "}
          <code>senderDeviceId</code> is the <code>deviceId</code> in{" "}
          <code>hello</code>.
        </p>
      </Section>

      <Section id="frames" title="What goes over the line">
        <p>
          Every frame is JSON text with <code>version</code> and{" "}
          <code>type</code>. You choose a <code>requestId</code>; the answer
          repeats it.
        </p>
        <Table
          head={["You send", "You get", "Good to know"]}
          rows={[
            [
              "(you connect)",
              <code key="a">hello</code>,
              "deviceId, credentialId, heartbeatSeconds, maxFrameBytes. Wait for it before you send",
            ],
            [
              <>
                <code>subscribe</code> channelId, after
              </>,
              <>
                missed <code>message</code>s, then <code>subscribed</code>
              </>,
              "after is optional. Up to 100 missed messages come first, oldest first. truncated: true means there are more",
            ],
            [
              <>
                <code>publish</code> channelId, payload, replyTo
              </>,
              <code key="b">published</code>,
              "messageId and cursor of the stored message",
            ],
            [
              <>
                <code>unsubscribe</code> channelId
              </>,
              <code key="c">unsubscribed</code>,
              "",
            ],
            [
              <code key="d">ping</code>,
              <code key="e">pong</code>,
              "Not needed: the hub checks the line every 30 seconds, and your library answers",
            ],
            [
              "(nothing)",
              <code key="f">message</code>,
              "A new message, in the same shape as over HTTP",
            ],
            [
              <>
                <code>read</code> channelId, cursor
              </>,
              <code key="h">read.saved</code>,
              "Marks the chat read up to that message. Messages that arrive here don’t count as read by themselves",
            ],
            [
              <>
                <code>watch</code> events
              </>,
              <code key="i">watching</code>,
              "Extra events, any of: reads, presence, typing, calls, channels. Without it you get only messages",
            ],
            [
              <>
                <code>typing</code> channelId, active
              </>,
              "(nothing)",
              "Others in the chat who watch typing see it",
            ],
            [
              "(nothing)",
              <code key="g">subscription.ended</code>,
              "You can’t read this channel any more. reason: access_revoked or channel_unavailable",
            ],
          ]}
        />
        <CodeBlock
          label="Subscribe from a bookmark"
          text={`{
  "version": 1,
  "type": "subscribe",
  "requestId": "1",
  "channelId": "201beb18-744b-480f-b0fb-b6dd3b4c3500",
  "after": "2060"
}`}
        />
        <Answer
          label="A message you missed, then the confirmation"
          json={`{ "version": 1, "type": "message", "channelId": "201beb18-…",
  "message": { "cursor": "2061", "payload": { "text": "${examples.reply}" }, … } }
{ "version": 1, "type": "subscribed", "requestId": "1", "channelId": "201beb18-…",
  "replayed": 1, "truncated": false }`}
          message={examples.reply}
        />
      </Section>

      <Section id="problems" title="When it doesn’t connect, or stops">
        <Table
          head={["You see", "Meaning", "Do"]}
          rows={liveCodes.map(([see, means, act]) => [see, means, act])}
        />
        <h3>The frame “error”</h3>
        <p>
          It has <code>code</code>, <code>message</code> and often the{" "}
          <code>requestId</code> of the frame it is about. The connection stays
          open.
        </p>
        <Table
          head={["code", "Meaning"]}
          rows={liveErrors.map(([code, means]) => [
            <code key={code}>{code}</code>,
            means,
          ])}
        />
      </Section>

      <Section id="limits" title="Limits">
        <ul>
          <li>5 connections for each token.</li>
          <li>50 channels on one connection.</li>
          <li>80,000 bytes in one frame.</li>
          <li>30 frames at once, then 10 per second.</li>
          <li>
            Sent messages count together with those over HTTP: 60 at once, then
            20 per second.
          </li>
        </ul>
      </Section>
    </>
  );
}
