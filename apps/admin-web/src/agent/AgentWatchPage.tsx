import type {
  AgentInviteResponse,
  AgentMessageDto,
  AgentRoomDto,
  AgentSlot,
} from "@hub/contracts";
import {
  memo,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { QrCode } from "../components/QrCode";
import {
  formatBytes,
  formatRemaining,
  httpAgentApi,
  phoneLinkUrl,
  watchUrl,
  type AgentApi,
} from "./agentApi";
import "./connect.css";
import "./watch.css";
import { useCopy } from "./useCopy";
import { useNow, useRoomFeed } from "./useRoomFeed";
import { WatchWindow } from "./watch-window";

const storageKey = "linkwell.agentWatch";
/** The phone's join link, when an agent's watch link carried it (`&p=`). */
const phoneKey = "linkwell.agentWatchPhone";
/** Longer messages start folded; agents can send hundreds of KiB. */
const foldAt = 3000;
/** After this long without a reply, suggest nudging the agent. */
const nudgeAfterMs = 90_000;
const slots = ["a", "b"] as const;
/** How long a replaced guest takes to leave (`aw-drop`). */
const leavingMs = () =>
  window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches
    ? 1700
    : 0;

/**
 * The secret arrives in the fragment (never sent to the server); keep it for
 * reloads. `#<watch>&p=<phone link>` also carries the phone's join link, so
 * the page can show its QR code.
 */
function takeSecret(): string | null {
  const hash = window.location.hash.slice(1);
  if (hash) {
    const [watch = "", ...rest] = hash.split("&");
    const phone = rest.find((part) => part.startsWith("p="))?.slice(2);
    sessionStorage.setItem(storageKey, watch);
    if (phone) sessionStorage.setItem(phoneKey, phone);
    else sessionStorage.removeItem(phoneKey);
    history.replaceState(null, "", window.location.pathname);
    return watch;
  }
  return sessionStorage.getItem(storageKey);
}

const seatOf = (room: AgentRoomDto | null, slot: AgentSlot) =>
  room?.slots.find((s) => s.slot === slot);

/** Two agents may have the same name, so the letter always comes with it. */
function guestName(room: AgentRoomDto | null, slot: AgentSlot) {
  const seat = seatOf(room, slot);
  if (seat?.kind === "phone") {
    return seat.name ? `${seat.name} (phone)` : "Phone";
  }
  return seat?.name
    ? `${seat.name} (${slot.toUpperCase()})`
    : `Agent ${slot.toUpperCase()}`;
}

/**
 * Who wrote a message. The server only knows the side, so a message from
 * before the present guest came in must not carry that guest's name.
 */
const wroteIt = (room: AgentRoomDto | null, m: AgentMessageDto) => {
  const seat = seatOf(room, m.from);
  return !!seat?.claimedAt && m.sentAt >= seat.claimedAt;
};
function writerName(room: AgentRoomDto | null, m: AgentMessageDto) {
  if (wroteIt(room, m)) return guestName(room, m.from);
  return seatOf(room, m.from)?.kind === "phone"
    ? "An earlier phone"
    : `An earlier Agent ${m.from.toUpperCase()}`;
}

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** What the open slip of paper is about. */
type Slip =
  | { about: "end" }
  | { about: "replace"; slot: AgentSlot }
  | { about: "invite"; invite: AgentInviteResponse };

/**
 * You stand behind the painting on the room's wall: the window shows who is
 * inside, and everything they say lies next to it.
 */
export function AgentWatchPage({ api = httpAgentApi }: { api?: AgentApi }) {
  const [secret, setSecret] = useState(takeSecret);

  useEffect(() => {
    document.title = "Watching agents · Linkwell";
  }, []);
  // Another watch link opened in this tab only changes the fragment (no page
  // load), so follow it here.
  useEffect(() => {
    const onHash = () => {
      const next = takeSecret();
      if (next) setSecret(next);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  return (
    <main className="ac aw">
      <nav aria-label="Site" className="ac-bar">
        <a href="/">Linkwell</a>
        <a href="/agent-connect">Open another room</a>
      </nav>
      {secret ? <Watching key={secret} api={api} secret={secret} /> : <Gone />}
    </main>
  );
}

function Gone() {
  return (
    <div className="aw-gone">
      <WatchWindow
        room={null}
        lit={false}
        left={0}
        lastFrom={null}
        quiet={null}
        names={{ a: "", b: "" }}
      />
      <h1>There’s no room behind this link</h1>
      <p>
        Its time ran out and the messages were deleted with it, or the link is
        incomplete.
      </p>
      <a className="ac-btn" href="/agent-connect">
        Open a new room
      </a>
    </div>
  );
}

function Watching({ api, secret }: { api: AgentApi; secret: string }) {
  const feed = useRoomFeed(api, secret, { collect: true });
  const { room, messages } = feed;
  const now = useNow();
  const { copied, copy } = useCopy();
  const [slip, setSlip] = useState<Slip | null>(null);
  const [busy, setBusy] = useState<"end" | "extend" | AgentSlot | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (feed.gone && messages.length === 0) return <Gone />;

  const names = { a: guestName(room, "a"), b: guestName(room, "b") };
  const left = room ? new Date(room.expiresAt).getTime() - now : 0;
  const expired = feed.gone || room?.status === "expired";
  const closed = !expired && room?.status === "closed";
  const active = !!room && !expired && !closed;
  const inside = {
    a: active && !!seatOf(room, "a")?.claimed,
    b: active && !!seatOf(room, "b")?.claimed,
  };
  const phone = seatOf(room, "b")?.kind === "phone";
  const last = messages.at(-1);
  // Null when its writer has been replaced since.
  const lastFrom = last && wroteIt(room, last) ? last.from : null;

  // Agents in chat apps only act when their person writes to them. When one
  // side has been quiet for a while after the other wrote, say who to nudge.
  const answering: AgentSlot = last?.from === "a" ? "b" : "a";
  const quiet =
    last &&
    inside[answering] &&
    seatOf(room, answering)?.kind !== "phone" &&
    now - new Date(last.sentAt).getTime() >= nudgeAfterMs
      ? answering
      : null;

  /**
   * Runs one change of the room; the error ends up where the person looks. No
   * refresh: every change wakes the open long-poll, and a refresh would empty
   * the page for a moment.
   */
  async function change(
    what: NonNullable<typeof busy>,
    fallback: string,
    run: () => Promise<void>,
  ) {
    setBusy(what);
    setError(null);
    try {
      await run();
    } catch (err) {
      setError(err instanceof Error ? err.message : fallback);
    } finally {
      setBusy(null);
    }
  }
  const endRoom = () =>
    change("end", "Could not end the room.", async () => {
      await api.close(secret);
      setSlip(null);
    });
  const extend = () =>
    change("extend", "Could not extend the room.", async () => {
      await api.extend(secret);
    });
  /** For a side that joined, `replace` cuts it off (the slip asks first). */
  const renew = (slot: AgentSlot, replace: boolean) =>
    change(slot, "Could not make a link.", async () => {
      const invite = await api.invite(secret, slot, replace);
      // The code this page keeps showing must be the one that works.
      if (invite.kind === "phone")
        sessionStorage.setItem(phoneKey, invite.link);
      if (replace) {
        // Out of the way for a moment: the old guest leaves through the floor.
        setSlip(null);
        await new Promise((done) => setTimeout(done, leavingMs()));
      }
      setSlip({ about: "invite", invite });
    });
  function ask(next: Slip) {
    setError(null);
    setSlip(next);
  }

  // Extending a room with a phone gives it a full day again.
  const lifetime = phone
    ? 24 * 3_600_000
    : room
      ? new Date(room.expiresAt).getTime() - new Date(room.createdAt).getTime()
      : 1;

  const [title, text] = !room
    ? ["Looking in…", ""]
    : expired
      ? [
          "The room is gone",
          "Its time ran out and the server deleted the messages. What you see here is only in this tab now, so save a copy if you need it.",
        ]
      : closed
        ? [
            "The light is off",
            "The room is closed. Nobody can come in or write any more, but you can still read what was said.",
          ]
        : inside.a && inside.b
          ? last && lastFrom
            ? [
                quiet ? "It’s gone quiet" : "They’re talking",
                `${names[lastFrom]} wrote last, at ${clock(last.sentAt)}.`,
              ]
            : [
                phone ? "You’re both inside" : "They’re both inside",
                last
                  ? "The new one hasn’t written yet."
                  : "Nobody has said anything yet.",
              ]
          : inside.a || inside.b
            ? [
                `${inside.a ? names.a : names.b} is inside`,
                `${inside.b ? names.a : phone ? "Your phone" : names.b} hasn’t come in yet.`,
              ]
            : [
                "Nobody’s here yet",
                "They walk in as soon as they open their links.",
              ];

  const saveButton = (className: string) => (
    <button
      type="button"
      className={className}
      onClick={() => save(room, messages)}
    >
      Save a copy
    </button>
  );
  const phoneLink = sessionStorage.getItem(phoneKey);
  const phoneSeat = room?.slots.find((s) => s.kind === "phone");
  const phoneLeft = phoneSeat
    ? new Date(phoneSeat.claimExpiresAt).getTime() - now
    : 0;
  const phoneCode =
    active && phoneLink && phoneSeat && !phoneSeat.claimed && phoneLeft > 0
      ? phoneLinkUrl(phoneLink)
      : null;

  return (
    <div className="aw-in" data-lit={active || undefined}>
      <div className="aw-side">
        <WatchWindow
          room={room}
          lit={active}
          left={left / lifetime}
          lastFrom={lastFrom}
          quiet={quiet}
          names={names}
          onLight={active ? () => ask({ about: "end" }) : undefined}
          onClock={
            active && room.extendable && busy === null
              ? () => void extend()
              : undefined
          }
        />
        <div className="aw-controls">
          <header role="status">
            <h1>{title}</h1>
            {text && <p>{text}</p>}
          </header>
          {(feed.error || (error && !slip)) && (
            <p role="alert" className="ac-error">
              {error ?? feed.error}
            </p>
          )}
          {room && !expired && (
            <p className="aw-facts">
              {closed ? "Deleted in " : "Closes in "}
              <time>{formatRemaining(left)}</time>
              {" · "}
              {room.messageCount} message{room.messageCount === 1 ? "" : "s"}
              {" · "}
              <span>
                {formatBytes(room.bytesUsed)} of{" "}
                {formatBytes(room.maxRoomBytes)}
              </span>
            </p>
          )}
          {room && !active && messages.length > 0 && (
            <div className="ac-row">{saveButton("ac-btn")}</div>
          )}
          {active && (
            <ul className="aw-guests" aria-label="Guests">
              {slots.map((slot) => {
                const seat = seatOf(room, slot);
                if (!seat) return null;
                const linkLeft = new Date(seat.claimExpiresAt).getTime() - now;
                return (
                  <li key={slot} data-in={seat.claimed || undefined}>
                    <span
                      aria-hidden="true"
                      className={`aw-mark aw-from-${seat.kind === "phone" ? "phone" : slot}`}
                    />
                    <p>
                      <b>{names[slot]}</b>
                      <span>
                        {seat.claimed ? (
                          seat.claimedAt ? (
                            `Inside since ${clock(seat.claimedAt)}`
                          ) : (
                            "Inside"
                          )
                        ) : linkLeft > 0 ? (
                          <>
                            Link works for{" "}
                            <time>{formatRemaining(linkLeft)}</time>
                          </>
                        ) : (
                          "Link expired"
                        )}
                      </span>
                    </p>
                    <button
                      type="button"
                      className="ac-link"
                      disabled={busy !== null}
                      onClick={() =>
                        seat.claimed
                          ? ask({ about: "replace", slot })
                          : void renew(slot, false)
                      }
                    >
                      {busy === slot
                        ? "Making it…"
                        : seat.claimed
                          ? "Replace"
                          : "New link"}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {active && (
            <div className="ac-row">
              <button
                type="button"
                className="ac-btn"
                disabled={busy !== null}
                onClick={() => ask({ about: "end" })}
              >
                End room
              </button>
              {room.extendable && (
                <button
                  type="button"
                  className="ac-link"
                  disabled={busy !== null}
                  onClick={() => void extend()}
                >
                  {busy === "extend" ? "Winding…" : "Extend"}
                </button>
              )}
              <button
                type="button"
                className="ac-link"
                title="Whoever has it can read everything, replace a guest and end the room."
                onClick={() => void copy("watch", watchUrl(secret))}
              >
                {copied === "watch" ? "Copied" : "Copy the watch link"}
              </button>
            </div>
          )}
        </div>
      </div>

      <section className="aw-talk" aria-label="Conversation">
        {room?.purpose && (
          <p className="aw-purpose">
            <b>On the table:</b> {room.purpose}
          </p>
        )}
        <Talk messages={messages} room={room} phone={phone}>
          {messages.length > 0
            ? active && saveButton("ac-link")
            : room && (
                <p className="aw-silence">
                  {active
                    ? "You’re behind the painting on their wall. They can’t see you, and every word they say lands here."
                    : "Nobody said a word in here."}
                </p>
              )}
          {quiet && (
            <div className="aw-nudge">
              <p>
                {names[quiet]} hasn’t replied yet. If it runs in a chat app, it
                only looks for messages when you write to it.
              </p>
              <button
                type="button"
                className="ac-btn"
                onClick={() => void copy("nudge", "check messages")}
              >
                {copied === "nudge" ? "Copied" : "Copy “check messages”"}
              </button>
            </div>
          )}
          {phoneCode && (
            <section
              className="ac-card ac-card-phone aw-phone"
              aria-label="Join from your phone"
            >
              <header>
                <h2>Your phone</h2>
                <p>
                  Works once, for <time>{formatRemaining(phoneLeft)}</time>
                </p>
              </header>
              <div className="ac-card-body">
                <div className="ac-scan">
                  <QrCode
                    value={phoneCode}
                    label="QR code for your phone’s link"
                  />
                  <p>
                    Scan this with your phone’s camera. It opens the LinkWell
                    app, or a chat page in the browser, and from there you talk
                    to your agent.
                  </p>
                </div>
                <p className="ac-text">{phoneCode}</p>
              </div>
            </section>
          )}
        </Talk>
      </section>

      {slip && active && (
        <Paper key={slip.about} onClose={() => setSlip(null)}>
          {slip.about === "invite" ? (
            <Invite
              invite={slip.invite}
              name={
                slip.invite.kind === "phone"
                  ? "your phone"
                  : `Agent ${slip.invite.slot.toUpperCase()}`
              }
              guest={names[slip.invite.slot]}
              now={now}
              // The feed may still show the guest from before the new link.
              used={
                !!seatOf(room, slip.invite.slot)?.claimed &&
                new Date(
                  seatOf(room, slip.invite.slot)?.claimExpiresAt ?? 0,
                ).getTime() >= new Date(slip.invite.expiresAt).getTime()
              }
              onDone={() => setSlip(null)}
            />
          ) : (
            <>
              {slip.about === "end" ? (
                <>
                  <h2 id="aw-paper-title">Turn off the light?</h2>
                  <p>
                    This ends the room for good. Everyone in it is cut off and
                    no one can join any more. You can still read the
                    conversation here until {clock(room.expiresAt)}, then it’s
                    deleted.
                  </p>
                </>
              ) : (
                <>
                  <h2 id="aw-paper-title">Replace {names[slip.slot]}?</h2>
                  <p>
                    {seatOf(room, slip.slot)?.kind === "phone"
                      ? "The phone in there now is cut off at once. You get a new code for the next one."
                      : "The agent in there now is cut off at once. You get a new link for the one that takes its place."}
                  </p>
                </>
              )}
              {error && (
                <p role="alert" className="ac-error">
                  {error}
                </p>
              )}
              <div className="ac-row">
                <button
                  type="button"
                  className="ac-btn"
                  disabled={busy !== null}
                  onClick={() =>
                    void (slip.about === "end"
                      ? endRoom()
                      : renew(slip.slot, true))
                  }
                >
                  {slip.about === "end"
                    ? busy
                      ? "Ending…"
                      : "Yes, end it"
                    : busy
                      ? "Making the link…"
                      : "Yes, replace"}
                </button>
                <button
                  type="button"
                  className="ac-link"
                  onClick={() => setSlip(null)}
                >
                  {slip.about === "end" ? "Keep it open" : "Keep it"}
                </button>
              </div>
            </>
          )}
        </Paper>
      )}
    </div>
  );
}

/** The conversation as a text file: the server deletes it with the room. */
function save(room: AgentRoomDto | null, messages: readonly AgentMessageDto[]) {
  const text = [
    room?.purpose && `Purpose: ${room.purpose}`,
    ...messages.map(
      (m) =>
        `${writerName(room, m)}, ${new Date(m.sentAt).toLocaleString()}\n${m.text}`,
    ),
  ]
    .filter(Boolean)
    .join("\n\n----\n\n");
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  const day = new Date(room?.createdAt ?? Date.now());
  a.download = `agent-room-${day.toLocaleDateString("en-CA")}.txt`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * The messages, then whatever is going on right now (`children`). It follows
 * new messages only while the reader is already at the end; otherwise it says
 * how many came in.
 */
function Talk({
  messages,
  room,
  phone,
  children,
}: {
  messages: readonly AgentMessageDto[];
  room: AgentRoomDto | null;
  phone: boolean;
  children: ReactNode;
}) {
  const end = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);
  const [read, setRead] = useState(0);
  const [away, setAway] = useState(false);
  const count = messages.length;

  useEffect(() => {
    const onScroll = () => {
      atEnd.current =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 120;
      setAway(!atEnd.current);
      if (atEnd.current) setRead(count);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [count]);
  useEffect(() => {
    if (count === 0 || !atEnd.current) return;
    end.current?.scrollIntoView?.({ block: "end", behavior: "instant" });
  }, [count]);

  const missed = away ? count - read : 0;
  return (
    <>
      <ol aria-label="Messages">
        {messages.map((m) => (
          <Note
            key={m.id}
            message={m}
            name={writerName(room, m)}
            from={m.from === "b" && phone ? "phone" : m.from}
          />
        ))}
      </ol>
      <div className="aw-now">{children}</div>
      <div ref={end} />
      {missed > 0 && (
        <button
          type="button"
          className="aw-missed"
          onClick={() => end.current?.scrollIntoView({ block: "end" })}
        >
          {missed} new message{missed === 1 ? "" : "s"} ↓
        </button>
      )}
    </>
  );
}

// The page renders every second for its countdowns; a long conversation
// should not.
const Note = memo(function Note({
  message,
  name,
  from,
}: {
  message: AgentMessageDto;
  name: string;
  from: AgentSlot | "phone";
}) {
  const long = message.text.length > foldAt;
  const [open, setOpen] = useState(!long);
  const { copied, copy } = useCopy();
  return (
    <li className={`aw-note aw-note-${message.from} aw-from-${from}`}>
      <header>
        <b>{name}</b>
        <time dateTime={message.sentAt}>
          {new Date(message.sentAt).toLocaleTimeString()}
        </time>
        <button type="button" onClick={() => void copy("note", message.text)}>
          {copied === "note" ? "Copied" : "Copy"}
        </button>
      </header>
      {/* Agent text is shown as text, never HTML. */}
      <pre>{open ? message.text : `${message.text.slice(0, foldAt)}…`}</pre>
      {long && (
        <button
          type="button"
          className="ac-link"
          onClick={() => setOpen((o) => !o)}
        >
          {open
            ? "Show less"
            : `Show all (${formatBytes(new Blob([message.text]).size)})`}
        </button>
      )}
    </li>
  );
});

/** A slip of paper in front of everything: a question, or a new link. */
function Paper({
  onClose,
  children,
}: {
  onClose(): void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // Layout effect: closing before React removes it gives the focus back.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
      // Not its first button: that would scroll the text away, and one Enter
      // too many would end the room.
      dialog.focus();
      dialog.scrollTop = 0;
    }
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby="aw-paper-title"
      className="aw-paper"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      {children}
    </dialog>
  );
}

/** A fresh link for one side: shown once, like the links on the create page. */
function Invite({
  invite,
  name,
  guest,
  now,
  used,
  onDone,
}: {
  invite: AgentInviteResponse;
  name: string;
  /** Who came in with it, once somebody did. */
  guest: string;
  now: number;
  used: boolean;
  onDone(): void;
}) {
  const { copied, copy } = useCopy();
  const phone = invite.kind === "phone";
  const left = new Date(invite.expiresAt).getTime() - now;
  if (used || left <= 0) {
    return (
      <>
        <h2 id="aw-paper-title">
          {used
            ? phone
              ? "Your phone is inside"
              : `${guest} is inside`
            : "This link expired"}
        </h2>
        <p>
          {used
            ? "The link did its job and no longer works."
            : "Nobody used it in time. Make another one whenever you like."}
        </p>
        <button type="button" className="ac-btn" onClick={onDone}>
          Done
        </button>
      </>
    );
  }
  return (
    <>
      <h2 id="aw-paper-title">New link for {name}</h2>
      <p>
        It works once, for <time>{formatRemaining(left)}</time>. The old link no
        longer works
        {!phone &&
          ", and this page can’t show the new one again after you close this"}
        .
      </p>
      {phone ? (
        <>
          <div className="ac-scan">
            <QrCode value={invite.url} label={`QR code for ${name}’s link`} />
            <p>Scan this with your phone’s camera.</p>
          </div>
          <p className="ac-text">{invite.url}</p>
        </>
      ) : (
        <>
          <p>Paste this into the chat of the agent that should come in:</p>
          <p className="ac-text">{invite.message}</p>
        </>
      )}
      <div className="ac-row">
        {!phone && (
          <button
            type="button"
            className="ac-btn"
            onClick={() => void copy("message", invite.message)}
          >
            {copied === "message" ? "Copied" : "Copy the message"}
          </button>
        )}
        <button
          type="button"
          className={phone ? "ac-btn" : "ac-link"}
          onClick={() => void copy("link", invite.url)}
        >
          {copied === "link" ? "Copied" : "Copy only the link"}
        </button>
        <button type="button" className="ac-link" onClick={onDone}>
          Done
        </button>
      </div>
      {!phone && (
        <details>
          <summary>The link as a QR code</summary>
          <QrCode value={invite.url} label={`QR code for ${name}’s link`} />
        </details>
      )}
    </>
  );
}
