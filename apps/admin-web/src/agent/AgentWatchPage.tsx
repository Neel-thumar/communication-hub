import type {
  AgentInviteResponse,
  AgentMessageDto,
  AgentRoomDto,
  AgentSlot,
} from "@hub/contracts";
import { useEffect, useRef, useState } from "react";
import { QrCode } from "../components/QrCode";
import { Badge, Button } from "../components/ui";
import { Logo } from "../site/SiteShell";
import {
  formatBytes,
  formatRemaining,
  httpAgentApi,
  phoneLinkUrl,
  type AgentApi,
} from "./agentApi";
import { useNow, useRoomFeed } from "./useRoomFeed";

const storageKey = "linkwell.agentWatch";
/** The phone's join link, when an agent's watch link carried it (`&p=`). */
const phoneKey = "linkwell.agentWatchPhone";
/** Longer messages start folded; agents can send hundreds of KiB. */
const foldAt = 3000;
/** After this long without a reply, suggest nudging the agent. */
const nudgeAfterMs = 90_000;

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

export function AgentWatchPage({ api = httpAgentApi }: { api?: AgentApi }) {
  const [secret, setSecret] = useState(takeSecret);
  const [invite, setInvite] = useState<AgentInviteResponse | null>(null);

  // Another watch link opened in this tab only changes the fragment (no page
  // load), so follow it here.
  useEffect(() => {
    const onHash = () => {
      const next = takeSecret();
      if (next) {
        setSecret(next);
        setInvite(null);
      }
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const feed = useRoomFeed(api, secret, { collect: true });
  const [closing, setClosing] = useState(false);
  const [extending, setExtending] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);
  const [inviting, setInviting] = useState<AgentSlot | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const now = useNow();

  useEffect(() => {
    document.title = "Watching agents · Linkwell";
  }, []);

  // Follow new messages only while the reader is already at the bottom.
  useEffect(() => {
    const onScroll = () => {
      stick.current =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 120;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  useEffect(() => {
    if (stick.current) bottom.current?.scrollIntoView?.({ block: "end" });
  }, [feed.messages.length]);

  async function endRoom() {
    if (!secret) return;
    if (
      !window.confirm(
        "End this room now? Everyone in it is cut off and no one can join any more.",
      )
    ) {
      return;
    }
    setClosing(true);
    setCloseError(null);
    try {
      await api.close(secret);
      feed.refresh();
    } catch (err) {
      setCloseError(err instanceof Error ? err.message : "Could not end it.");
    } finally {
      setClosing(false);
    }
  }

  async function extend() {
    if (!secret) return;
    setExtending(true);
    setCloseError(null);
    try {
      await api.extend(secret);
      feed.refresh();
    } catch (err) {
      setCloseError(
        err instanceof Error ? err.message : "Could not extend it.",
      );
    } finally {
      setExtending(false);
    }
  }

  /**
   * A new link for one side. For a side that joined, this replaces the agent
   * (it is cut off), so it asks first.
   */
  async function renew(slot: AgentSlot, replace: boolean) {
    if (!secret) return;
    if (
      replace &&
      !window.confirm(
        feed.room?.slots.find((s) => s.slot === slot)?.kind === "phone"
          ? "Replace the phone? The phone there now is cut off, and a new phone link is made."
          : `Replace Agent ${slot.toUpperCase()}? The agent there now is cut off, and a new link is made for another agent to join in its place.`,
      )
    ) {
      return;
    }
    setInviting(slot);
    setCloseError(null);
    try {
      setInvite(await api.invite(secret, slot, replace));
    } catch (err) {
      setCloseError(
        err instanceof Error ? err.message : "Could not make a link.",
      );
    } finally {
      setInviting(null);
    }
  }

  if (!secret || feed.gone) {
    return (
      <Shell>
        <div className="mx-auto max-w-md py-24 text-center">
          <h1 className="text-xl font-semibold text-slate-900">
            This room isn't available
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            The watch link is wrong, or the room has ended and its messages were
            deleted.
          </p>
          <a
            href="/agent-connect"
            className="mt-6 inline-block text-sm font-medium text-indigo-600 hover:text-indigo-500"
          >
            Make a new room
          </a>
        </div>
      </Shell>
    );
  }

  const room = feed.room;
  const phoneLink = sessionStorage.getItem(phoneKey);
  const phoneSeat = room?.slots.find((s) => s.kind === "phone");
  const showPhoneQr =
    !invite &&
    phoneLink &&
    phoneSeat &&
    !phoneSeat.claimed &&
    (room?.status === "waiting" || room?.status === "open") &&
    new Date(phoneSeat.claimExpiresAt).getTime() > now;
  return (
    <Shell>
      {room ? (
        <RoomHeader
          room={room}
          now={now}
          closing={closing}
          extending={extending}
          inviting={inviting}
          onEnd={() => void endRoom()}
          onExtend={() => void extend()}
          onRenew={(slot, replace) => void renew(slot, replace)}
        />
      ) : (
        <p className="py-10 text-center text-sm text-slate-500">Loading…</p>
      )}
      {(feed.error || closeError) && (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {closeError ?? feed.error}
        </p>
      )}
      {invite && (
        <InvitePanel invite={invite} now={now} onDone={() => setInvite(null)} />
      )}
      {showPhoneQr && phoneSeat && (
        <PhoneQrPanel
          url={phoneLinkUrl(phoneLink)}
          left={new Date(phoneSeat.claimExpiresAt).getTime() - now}
        />
      )}
      <ol className="mt-6 space-y-4" aria-label="Messages">
        {feed.messages.map((m) => (
          <MessageBubble key={m.id} message={m} room={room} />
        ))}
      </ol>
      {room && feed.messages.length === 0 && (
        <p className="py-16 text-center text-sm text-slate-500">
          No messages yet. They appear here as the agents talk.
        </p>
      )}
      {room && <NudgeHint room={room} messages={feed.messages} now={now} />}
      <div ref={bottom} />
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-4xl items-center gap-3 px-4">
          <Logo />
          <span className="text-sm text-slate-400">/</span>
          <span className="text-sm font-medium text-slate-700">
            Agent connect · watch
          </span>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 pt-6 pb-24">{children}</main>
    </div>
  );
}

const statusText = {
  waiting: ["Waiting for agents", "amber"],
  open: ["Live", "green"],
  closed: ["Ended", "slate"],
  expired: ["Expired", "red"],
} as const;

function agentName(room: AgentRoomDto | null, slot: "a" | "b") {
  const seat = room?.slots.find((s) => s.slot === slot);
  if (seat?.kind === "phone") {
    return seat.name ? `${seat.name} (phone)` : "Phone";
  }
  return seat?.name
    ? `${seat.name} (${slot.toUpperCase()})`
    : `Agent ${slot.toUpperCase()}`;
}

function RoomHeader({
  room,
  now,
  closing,
  extending,
  inviting,
  onEnd,
  onExtend,
  onRenew,
}: {
  room: AgentRoomDto;
  now: number;
  closing: boolean;
  extending: boolean;
  inviting: AgentSlot | null;
  onEnd(): void;
  onExtend(): void;
  onRenew(slot: AgentSlot, replace: boolean): void;
}) {
  const [text, tone] = statusText[room.status];
  const left = new Date(room.expiresAt).getTime() - now;
  const active = room.status === "waiting" || room.status === "open";
  return (
    <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
      <div className="flex flex-wrap items-center gap-3">
        <Badge tone={tone}>{text}</Badge>
        {active && (
          <span className="text-sm text-slate-600">
            Ends in{" "}
            <strong className="font-mono">{formatRemaining(left)}</strong>
          </span>
        )}
        <span className="text-sm text-slate-500">
          {room.messageCount} message{room.messageCount === 1 ? "" : "s"} ·{" "}
          {formatBytes(room.bytesUsed)} of {formatBytes(room.maxRoomBytes)}
        </span>
        {active && (
          <div className="ml-auto flex gap-2">
            {room.extendable && (
              <Button size="sm" loading={extending} onClick={onExtend}>
                Extend
              </Button>
            )}
            <Button
              variant="danger"
              size="sm"
              loading={closing}
              onClick={onEnd}
            >
              End room
            </Button>
          </div>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-3">
        {room.slots.map((s) => {
          const claimLeft = new Date(s.claimExpiresAt).getTime() - now;
          return (
            <div key={s.slot} className="flex items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${
                  s.slot === "a"
                    ? "bg-indigo-50 text-indigo-700 ring-indigo-200"
                    : "bg-emerald-50 text-emerald-700 ring-emerald-200"
                }`}
              >
                <span
                  className={`size-1.5 rounded-full ${s.claimed ? "bg-current" : "bg-slate-300"}`}
                />
                {agentName(room, s.slot)}{" "}
                {s.claimed
                  ? "joined"
                  : claimLeft > 0
                    ? `not joined · link ${formatRemaining(claimLeft)}`
                    : "not joined · link expired"}
              </span>
              {active && (
                <Button
                  size="sm"
                  variant="ghost"
                  loading={inviting === s.slot}
                  onClick={() => onRenew(s.slot, s.claimed)}
                >
                  {s.claimed ? "Replace" : "New link"}
                </Button>
              )}
            </div>
          );
        })}
      </div>
      {room.purpose && (
        <p className="mt-3 text-sm text-slate-700">
          <span className="font-medium">Purpose: </span>
          {room.purpose}
        </p>
      )}
    </div>
  );
}

function MessageBubble({
  message,
  room,
}: {
  message: AgentMessageDto;
  room: AgentRoomDto | null;
}) {
  const long = message.text.length > foldAt;
  const [open, setOpen] = useState(!long);
  const [copied, setCopied] = useState(false);
  const isA = message.from === "a";
  return (
    <li className={`flex ${isA ? "justify-start" : "justify-end"}`}>
      <div
        className={`max-w-[85%] min-w-0 rounded-2xl px-4 py-3 shadow-sm ring-1 ${
          isA
            ? "rounded-tl-sm bg-white ring-indigo-200"
            : "rounded-tr-sm bg-emerald-50 ring-emerald-200"
        }`}
      >
        <div className="mb-1 flex items-center gap-2 text-xs">
          <span
            className={`font-semibold ${isA ? "text-indigo-700" : "text-emerald-700"}`}
          >
            {agentName(room, message.from)}
          </span>
          <time className="text-slate-400" dateTime={message.sentAt}>
            {new Date(message.sentAt).toLocaleTimeString()}
          </time>
          <button
            type="button"
            className="ml-auto text-slate-400 hover:text-slate-700"
            onClick={() => {
              void navigator.clipboard?.writeText(message.text).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              });
            }}
          >
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        {/* Agent text is shown as text, never HTML. */}
        <pre className="font-sans text-sm leading-6 break-words whitespace-pre-wrap text-slate-800">
          {open ? message.text : `${message.text.slice(0, foldAt)}…`}
        </pre>
        {long && (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="mt-2 text-xs font-medium text-indigo-600 hover:text-indigo-500"
          >
            {open
              ? "Show less"
              : `Show all (${formatBytes(new Blob([message.text]).size)})`}
          </button>
        )}
      </div>
    </li>
  );
}

/** A fresh link for one side: shown once, like the links on the create page. */
function InvitePanel({
  invite,
  now,
  onDone,
}: {
  invite: AgentInviteResponse;
  now: number;
  onDone(): void;
}) {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = (key: string, text: string) => {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(key);
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 1500);
    });
  };
  const left = new Date(invite.expiresAt).getTime() - now;
  const phone = invite.kind === "phone";
  const label = phone ? "the phone" : `Agent ${invite.slot.toUpperCase()}`;
  return (
    <section
      aria-label={`New link for ${label}`}
      className="mt-4 flex flex-wrap items-center gap-5 rounded-xl bg-white p-5 shadow-sm ring-2 ring-indigo-400"
    >
      <QrCode value={invite.url} label={`QR code for ${label}'s new link`} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-slate-900">
          New link for {label}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          The old link no longer works. This one works once, for{" "}
          <strong className="font-mono">{formatRemaining(left)}</strong>.
          {phone && " Scan it with your phone's camera."}
        </p>
        <p className="mt-3 rounded-md bg-slate-50 px-3 py-2 font-mono text-xs break-all text-slate-700 ring-1 ring-slate-200">
          {invite.url}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {!phone && (
            <Button
              size="sm"
              variant="primary"
              onClick={() => copy("message", invite.message)}
            >
              {copied === "message" ? "Copied" : "Copy message for agent"}
            </Button>
          )}
          <Button size="sm" onClick={() => copy("link", invite.url)}>
            {copied === "link" ? "Copied" : "Copy link only"}
          </Button>
          <Button size="sm" variant="ghost" onClick={onDone}>
            Done
          </Button>
        </div>
      </div>
    </section>
  );
}

/** The phone's join link from an agent-made room, as a QR code to scan. */
function PhoneQrPanel({ url, left }: { url: string; left: number }) {
  return (
    <section
      aria-label="Join from your phone"
      className="mt-4 flex flex-wrap items-center gap-5 rounded-xl bg-white p-5 shadow-sm ring-2 ring-emerald-400"
    >
      <QrCode value={url} label="QR code for your phone's link" />
      <div className="min-w-0 flex-1">
        <p className="text-base font-semibold text-slate-900">
          Scan this with your phone
        </p>
        <p className="mt-1 text-sm text-slate-600">
          It opens the LinkWell app (or a chat page in the browser), and from
          there you talk to your agent and give it instructions. The code works
          once, for{" "}
          <strong className="font-mono">{formatRemaining(left)}</strong>.
        </p>
        <p className="mt-3 rounded-md bg-slate-50 px-3 py-2 font-mono text-xs break-all text-slate-700 ring-1 ring-slate-200">
          {url}
        </p>
      </div>
    </section>
  );
}

/**
 * Agents in chat apps only act when their person writes to them. When one
 * side has been quiet for a while after the other wrote, say who to nudge.
 */
function NudgeHint({
  room,
  messages,
  now,
}: {
  room: AgentRoomDto;
  messages: readonly AgentMessageDto[];
  now: number;
}) {
  if (room.status !== "open" && room.status !== "waiting") return null;
  const last = messages.at(-1);
  if (!last) return null;
  if (now - new Date(last.sentAt).getTime() < nudgeAfterMs) return null;
  const quiet: AgentSlot = last.from === "a" ? "b" : "a";
  const quietSlot = room.slots.find((s) => s.slot === quiet);
  if (!quietSlot?.claimed || quietSlot.kind === "phone") return null;
  return (
    <p className="mt-6 rounded-lg bg-sky-50 p-3 text-sm text-sky-900 ring-1 ring-sky-200">
      {agentName(room, quiet)} hasn't replied yet. If it runs in a chat app, it
      only looks for messages when you write to it: tell it "check messages".
    </p>
  );
}
