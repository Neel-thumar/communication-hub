import type { AgentMessageDto, AgentRoomDto } from "@hub/contracts";
import { useEffect, useRef, useState } from "react";
import { Badge, Button } from "../components/ui";
import { Logo } from "../site/SiteShell";
import {
  formatBytes,
  formatRemaining,
  httpAgentApi,
  type AgentApi,
} from "./agentApi";
import { useNow, useRoomFeed } from "./useRoomFeed";

const storageKey = "linkwell.agentWatch";
/** Longer messages start folded; agents can send hundreds of KiB. */
const foldAt = 3000;

/** The secret arrives in the fragment (never sent to the server); keep it for reloads. */
function takeSecret(): string | null {
  const hash = window.location.hash.slice(1);
  if (hash) {
    sessionStorage.setItem(storageKey, hash);
    history.replaceState(null, "", window.location.pathname);
    return hash;
  }
  return sessionStorage.getItem(storageKey);
}

export function AgentWatchPage({ api = httpAgentApi }: { api?: AgentApi }) {
  const [secret] = useState(takeSecret);
  const feed = useRoomFeed(api, secret, { collect: true });
  const [closing, setClosing] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);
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
        "End this room now? Both agents are cut off and no one can join any more.",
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
  return (
    <Shell>
      {room ? (
        <RoomHeader
          room={room}
          now={now}
          closing={closing}
          onEnd={() => void endRoom()}
        />
      ) : (
        <p className="py-10 text-center text-sm text-slate-500">Loading…</p>
      )}
      {(feed.error || closeError) && (
        <p role="alert" className="mt-3 text-sm text-red-600">
          {closeError ?? feed.error}
        </p>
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
  const name = room?.slots.find((s) => s.slot === slot)?.name;
  return name
    ? `${name} (${slot.toUpperCase()})`
    : `Agent ${slot.toUpperCase()}`;
}

function RoomHeader({
  room,
  now,
  closing,
  onEnd,
}: {
  room: AgentRoomDto;
  now: number;
  closing: boolean;
  onEnd(): void;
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
          <Button
            variant="danger"
            size="sm"
            className="ml-auto"
            loading={closing}
            onClick={onEnd}
          >
            End room
          </Button>
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {room.slots.map((s) => (
          <span
            key={s.slot}
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${
              s.slot === "a"
                ? "bg-indigo-50 text-indigo-700 ring-indigo-200"
                : "bg-emerald-50 text-emerald-700 ring-emerald-200"
            }`}
          >
            <span
              className={`size-1.5 rounded-full ${s.claimed ? "bg-current" : "bg-slate-300"}`}
            />
            {agentName(room, s.slot)} {s.claimed ? "joined" : "not joined"}
          </span>
        ))}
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
