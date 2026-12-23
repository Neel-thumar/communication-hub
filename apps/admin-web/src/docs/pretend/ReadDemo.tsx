import { useEffect, useRef, useState } from "react";
import type { MessageDto, MessageListResponse } from "@hub/contracts";
import { inJson, question, reply } from "../examples";
import { Marked } from "../parts";
import { PretendHub, type PretendDevice } from "./hub";

const textOf = (message: MessageDto) =>
  (message.payload as { text: string }).text;

const fromPhone = [
  "Is there room on the disk now?",
  "OK. Same time tomorrow.",
  "Thanks!",
];
const fromAgent = ["Done. 35 old backups deleted.", "Yes, 120 GB free."];

/** backup-agent has asked; the phone has answered twice; nothing read yet. */
function begin() {
  const hub = new PretendHub();
  write(hub, hub.agent, question);
  const bookmark = hub.stored[0]!.cursor;
  write(hub, hub.phone, reply);
  write(hub, hub.phone, "And tell me when it’s done.");
  return { hub, bookmark };
}
function write(hub: PretendHub, from: PretendDevice, text: string) {
  hub.request({
    method: "POST",
    path: `/channels/${hub.channel.id}/messages`,
    token: from.token,
    body: { payload: { text } },
  });
}

/**
 * The channel as people see it (oldest on top) beside the hub's answer (newest
 * on top): the difference that breaks most first bots.
 */
export function ReadDemo() {
  const [{ hub, bookmark: first }] = useState(begin);
  const [bookmark, setBookmark] = useState(first);
  const [messages, setMessages] = useState<readonly MessageDto[]>(() => [
    ...hub.stored,
  ]);
  const [asked, setAsked] = useState<{
    after: string;
    messages: readonly MessageDto[];
  } | null>(null);
  const [phoneWrote, setPhoneWrote] = useState(0);
  const [agentWrote, setAgentWrote] = useState(0);
  const [said, setSaid] = useState(
    "The bookmark is at backup-agent’s own question. Two answers are waiting.",
  );
  const status = useRef<HTMLParagraphElement>(null);
  const chat = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = chat.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, bookmark]);
  // On a phone the answer can be below the screen.
  useEffect(() => {
    if (asked) status.current?.scrollIntoView?.({ block: "nearest" });
  }, [asked]);

  function ask() {
    const { body } = hub.request({
      method: "GET",
      path: `/channels/${hub.channel.id}/messages?after=${bookmark}`,
      token: hub.agent.token,
    });
    const page = (body as MessageListResponse).messages;
    setAsked({ after: bookmark, messages: page });
    const newest = page[0];
    if (!newest) {
      setSaid("Nothing new. The bookmark stays where it is.");
      return;
    }
    setBookmark(newest.cursor);
    const own = page.some((m) => m.senderDeviceId === hub.agent.id);
    setSaid(
      page.length === 1
        ? `The answer has one message. Its cursor, ${newest.cursor}, is the new bookmark.${own ? " It is backup-agent’s own message, so it skips it." : ""}`
        : `The answer has ${page.length} messages, the newest on top. backup-agent works from the bottom up. The new bookmark is the cursor of the top one, ${newest.cursor}.${own ? " It skips what it wrote itself." : ""}`,
    );
  }

  function phoneWrites() {
    write(hub, hub.phone, fromPhone[phoneWrote % fromPhone.length]!);
    setPhoneWrote(phoneWrote + 1);
    setMessages([...hub.stored]);
    setSaid("The phone wrote. backup-agent doesn’t know until it asks.");
  }
  function agentWrites() {
    write(hub, hub.agent, fromAgent[agentWrote % fromAgent.length]!);
    setAgentWrote(agentWrote + 1);
    setMessages([...hub.stored]);
    setSaid("backup-agent wrote. Ask, and see its own message come back.");
  }

  return (
    <section className="d-toy d-read" aria-labelledby="read-title">
      <p id="read-title" className="d-try-title">
        <b>Try it here.</b> A pretend hub again: nothing leaves this page.
      </p>
      <div className="d-read-channel">
        <p>
          <b>The channel</b> oldest on top
        </p>
        {/* Focusable, so the keyboard can scroll it. */}
        <ol ref={chat} tabIndex={0} aria-label="Messages in the channel">
          {messages.map((message) => (
            <li
              key={message.id}
              data-new={+message.cursor > +bookmark || undefined}
            >
              <span>
                {message.cursor}{" "}
                {message.senderDeviceId === hub.agent.id
                  ? "backup-agent"
                  : "phone"}
              </span>
              <p>{textOf(message)}</p>
              {message.cursor === bookmark && <b>Bookmark: {bookmark}</b>}
            </li>
          ))}
        </ol>
      </div>
      <div className="d-read-answer">
        <div className="d-code">
          <pre>
            <code>
              GET …/messages?after=<strong>{asked?.after ?? bookmark}</strong>
            </code>
          </pre>
        </div>
        <div className="d-answer">
          <p>
            <b>The answer</b> newest on top
          </p>
          {!asked && <p>Press “Ask for new messages”.</p>}
          {asked?.messages.length === 0 && (
            <p>
              <code>{'"messages": []'}</code>
            </p>
          )}
          <ol>
            {asked?.messages.map((message, index) => (
              <li key={message.id}>
                <code>
                  <Marked
                    text={`{ "cursor": "${message.cursor}", "payload": { "text": "${inJson(textOf(message))}" }, … }`}
                    message={inJson(textOf(message))}
                  />
                </code>
                {index === 0 && <span>new bookmark</span>}
                {message.senderDeviceId === hub.agent.id && (
                  <span>its own: skip it</span>
                )}
              </li>
            ))}
          </ol>
        </div>
      </div>
      <div className="d-try-next d-read-next">
        <p ref={status} role="status">
          {said}
        </p>
        <button type="button" className="d-button" onClick={ask}>
          Ask for new messages
        </button>
        <button type="button" className="d-quiet" onClick={phoneWrites}>
          Let the phone write
        </button>
        <button type="button" className="d-quiet" onClick={agentWrites}>
          Let backup-agent reply
        </button>
      </div>
    </section>
  );
}
