import { useEffect, useRef, useState, type FormEvent } from "react";
import type { MessageDto } from "@hub/contracts";
import { Agent } from "../drawings";
import { inJson, inShell, question, sendCurl } from "../examples";
import { Marked, Scroller } from "../parts";
import { PretendHub, statusLine, type HubAnswer } from "./hub";

const textOf = (message: MessageDto) =>
  (message.payload as { text: string }).text;

/** Pretty JSON with the payload on one line, to keep the answer short. */
const show = (body: unknown) =>
  JSON.stringify(body, null, 2).replace(
    /"payload": \{\n\s+(.*)\n\s+\}/,
    '"payload": { $1 }',
  );

/** Before the first Send: the same lines, so nothing moves when it comes. */
const ghost = `{
  "id": …,
  "channelId": …,
  "senderDeviceId": …,
  "type": "chat.message",
  "payload": { "text": … },
  "createdAt": …,
  "cursor": …,
  "replyTo": …
}`;

/** Send a message in a hub that lives in this component. */
export function SendDemo() {
  const [hub] = useState(() => new PretendHub());
  const [text, setText] = useState(question);
  const [answer, setAnswer] = useState<HubAnswer | null>(null);
  const [arrived, setArrived] = useState<readonly MessageDto[]>([]);
  const [access, setAccess] = useState(true);
  const [said, setSaid] = useState("Press Send and watch the phone.");
  const chat = useRef<HTMLDivElement>(null);
  const sent = arrived.length > 0;

  useEffect(() => {
    const el = chat.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [arrived]);

  function send(event: FormEvent) {
    event.preventDefault();
    const next = hub.request({
      method: "POST",
      path: `/channels/${hub.channel.id}/messages`,
      token: hub.agent.token,
      body: { payload: { text } },
    });
    setAnswer(next);
    if (next.status === 201) setArrived([...hub.stored]);
    const line = statusLine(next.status);
    const why =
      next.status === 404
        ? " The hub doesn’t tell an outsider that the channel exists."
        : "";
    setSaid(
      next.status === 201
        ? `${line}. The message is on the phone.`
        : `${line}. Nothing arrived.${why}`,
    );
  }

  function toggleAccess() {
    hub.assignAgent(!access);
    setAccess(!access);
    setSaid(
      access
        ? "backup-agent can’t use this channel now. Send again."
        : "backup-agent can use this channel again. Send again.",
    );
  }

  const refused = answer && answer.status !== 201 ? answer : null;
  const trimmed = text.trim();
  return (
    <section className="d-try" aria-labelledby="try-title">
      <p id="try-title" className="d-try-title">
        <b>Try it here first.</b> This is a pretend hub: nothing leaves this
        page.
      </p>
      <form onSubmit={send} className="d-try-form">
        <Agent relieved={sent} />
        <label>
          <span>Message from backup-agent</span>
          <textarea
            rows={1}
            value={text}
            autoComplete="off"
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey) return;
              if (event.nativeEvent.isComposing) return;
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }}
          />
        </label>
        <button type="submit" className="d-button">
          Send
        </button>
      </form>

      <div className="d-phone">
        <p>
          <b>backups</b> on my phone
        </p>
        <div ref={chat} className="d-phone-chat">
          {sent ? (
            arrived.map((message) => (
              <div key={message.id} className="d-bubble">
                <span>backup-agent</span>
                <p>{textOf(message)}</p>
              </div>
            ))
          ) : (
            <p className="d-phone-empty">No messages yet</p>
          )}
        </div>
      </div>

      <div className="d-code d-try-request">
        <div className="d-code-bar">
          <span>The request</span>
        </div>
        <Scroller label="The request">
          <Marked
            text={sendCurl(text)}
            message={inShell(inJson(text)) || undefined}
          />
        </Scroller>
      </div>

      <div
        className="d-answer d-wrap d-try-answer"
        data-empty={!answer || undefined}
      >
        <div className="d-code-bar">
          <span>
            {answer ? "The answer" : "The answer will look like this"}{" "}
            {answer && <b>{statusLine(answer.status)}</b>}
          </span>
        </div>
        <pre>
          <code>
            {answer ? (
              <Marked
                text={show(answer.body)}
                message={refused ? undefined : inJson(trimmed) || undefined}
                point={
                  refused
                    ? inJson(
                        (refused.body as { error: { message: string } }).error
                          .message,
                      )
                    : undefined
                }
              />
            ) : (
              ghost
            )}
          </code>
        </pre>
      </div>

      <div className="d-try-next">
        <p role="status">{said}</p>
        {sent && (
          <button type="button" className="d-quiet" onClick={toggleAccess}>
            {access
              ? "Now take away its access to this channel"
              : "Give its access back"}
          </button>
        )}
      </div>
    </section>
  );
}
