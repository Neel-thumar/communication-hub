import type {
  AgentInviteResponse,
  AgentMessageDto,
  AgentRoomDto,
  AgentSlot,
} from "@hub/contracts";
import { useEffect, useRef, useState } from "react";
import { Badge, Button } from "../components/ui";
import { Logo } from "../site/SiteShell";
import {
  agentPrompt,
  formatRemaining,
  httpAgentApi,
  type AgentApi,
} from "./agentApi";
import { useNow, useRoomFeed } from "./useRoomFeed";

/**
 * The phone's seat in an agent room, in the browser: the fallback for phones
 * without the LinkWell app. The join link arrives in the fragment
 * (`/agent-connect/phone#lwl_...`); joining spends it and keeps the seat's
 * token on this phone, so the room survives reloads for its whole life.
 * The phone token also works on the watch calls, so this page reads the room
 * through `useRoomFeed` and can renew/replace the agent, extend and end it.
 */

const linkKey = "linkwell.agentPhoneLink";
const sessionKey = "linkwell.agentPhone";

interface PhoneSession {
  token: string;
  slot: AgentSlot;
}

function takeLink(): string | null {
  const hash = window.location.hash.slice(1);
  if (hash) {
    sessionStorage.setItem(linkKey, hash);
    history.replaceState(null, "", window.location.pathname);
    return hash;
  }
  return sessionStorage.getItem(linkKey);
}

function loadSession(): PhoneSession | null {
  try {
    const raw = localStorage.getItem(sessionKey);
    return raw ? (JSON.parse(raw) as PhoneSession) : null;
  } catch {
    return null;
  }
}

const isAndroid = () => /Android/i.test(navigator.userAgent);

/** Opens the LinkWell app on Android, or the download section without it. */
function appIntent(link: string) {
  const origin = window.location.origin;
  const query = new URLSearchParams({ hub: origin, link });
  const fallback = encodeURIComponent(`${origin}/#mobile-app`);
  return `intent://agent-connect?${query}#Intent;scheme=linkwell;package=com.linkwell.app;S.browser_fallback_url=${fallback};end`;
}

export function AgentPhonePage({ api = httpAgentApi }: { api?: AgentApi }) {
  const [link, setLink] = useState(takeLink);
  const [session, setSession] = useState(loadSession);

  useEffect(() => {
    document.title = "Talk to your agent · Linkwell";
    const onHash = () => setLink(takeLink());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  function joined(next: PhoneSession) {
    localStorage.setItem(sessionKey, JSON.stringify(next));
    sessionStorage.removeItem(linkKey);
    setLink(null);
    setSession(next);
  }

  function forget() {
    localStorage.removeItem(sessionKey);
    setSession(null);
  }

  if (link) {
    return (
      <JoinScreen
        api={api}
        link={link}
        hasRoom={session !== null}
        onJoined={joined}
        onCancel={
          session
            ? () => {
                sessionStorage.removeItem(linkKey);
                setLink(null);
              }
            : undefined
        }
      />
    );
  }
  if (session) {
    return <PhoneChat api={api} session={session} onForget={forget} />;
  }
  return (
    <Shell>
      <Notice title="No room on this phone">
        Scan the QR code your agent or the agent connect page showed you, or
        open the phone link again.
      </Notice>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-slate-50">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-12 max-w-2xl items-center gap-3 px-4">
          <Logo />
          <span className="text-sm text-slate-400">/</span>
          <span className="text-sm font-medium text-slate-700">Agent chat</span>
        </div>
      </header>
      {children}
    </div>
  );
}

function Notice({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-md px-6 py-20 text-center">
      <h1 className="text-xl font-semibold text-slate-900">{title}</h1>
      <p className="mt-2 text-sm text-slate-600">{children}</p>
      <a
        href="/agent-connect"
        className="mt-6 inline-block text-sm font-medium text-indigo-600 hover:text-indigo-500"
      >
        Make a new room
      </a>
    </div>
  );
}

function JoinScreen({
  api,
  link,
  hasRoom,
  onJoined,
  onCancel,
}: {
  api: AgentApi;
  link: string;
  hasRoom: boolean;
  onJoined(session: PhoneSession): void;
  onCancel: (() => void) | undefined;
}) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function join() {
    setBusy(true);
    setError(null);
    try {
      const claimed = await api.claim(link, name);
      onJoined({ token: claimed.token, slot: claimed.you });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell>
      <main className="mx-auto w-full max-w-md px-6 py-10">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Talk to your agent from this phone
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Join the room to chat with your AI agent and give it instructions. No
          account needed. The link works once: after you join, this phone keeps
          the room until it ends.
        </p>
        {isAndroid() && (
          <a
            href={appIntent(link)}
            className="mt-5 flex w-full items-center justify-center rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white"
          >
            Open in the LinkWell app
          </a>
        )}
        <label
          htmlFor="phone-name"
          className="mt-6 block text-sm font-medium text-slate-900"
        >
          Your name for the agent{" "}
          <span className="font-normal text-slate-500">(optional)</span>
        </label>
        <input
          id="phone-name"
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
          className="mt-2 w-full rounded-lg border-0 px-3 py-2 text-sm text-slate-900 ring-1 ring-slate-300 focus:ring-2 focus:ring-indigo-600 focus:outline-none"
        />
        {error && (
          <p role="alert" className="mt-3 text-sm text-red-600">
            {error}
          </p>
        )}
        {hasRoom && (
          <p className="mt-3 text-xs text-amber-700">
            This phone is already in a room. Joining this one replaces it here.
          </p>
        )}
        <Button
          variant="primary"
          className="mt-5 w-full"
          loading={busy}
          onClick={() => void join()}
        >
          Join chat
        </Button>
        {onCancel && (
          <Button variant="ghost" className="mt-2 w-full" onClick={onCancel}>
            Back to my current room
          </Button>
        )}
      </main>
    </Shell>
  );
}

function PhoneChat({
  api,
  session,
  onForget,
}: {
  api: AgentApi;
  session: PhoneSession;
  onForget(): void;
}) {
  const feed = useRoomFeed(api, session.token, { collect: true });
  const now = useNow();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [busy, setBusy] = useState<"extend" | "end" | "agent" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [invite, setInvite] = useState<AgentInviteResponse | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const room = feed.room;
  const agentSlot: AgentSlot = session.slot === "a" ? "b" : "a";
  const agent = room?.slots.find((s) => s.slot === agentSlot);
  const active = room?.status === "waiting" || room?.status === "open";

  useEffect(() => {
    bottom.current?.scrollIntoView?.({ block: "end" });
  }, [feed.messages.length]);

  async function act(
    kind: "extend" | "end" | "agent",
    run: () => Promise<void>,
  ) {
    setBusy(kind);
    setError(null);
    try {
      // No refresh: every change wakes the open long-poll with the new room.
      await run();
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work.");
    } finally {
      setBusy(null);
    }
  }

  async function send() {
    const message = text.trim();
    if (!message) return;
    setSending(true);
    setError(null);
    try {
      await api.send(session.token, message, crypto.randomUUID());
      setText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send.");
    } finally {
      setSending(false);
    }
  }

  if (feed.gone) {
    return (
      <Shell>
        <Notice title="This room has ended">
          The room was ended or replaced, or its time ran out.{" "}
          <button
            type="button"
            className="font-medium text-indigo-600"
            onClick={onForget}
          >
            Forget it on this phone
          </button>
        </Notice>
      </Shell>
    );
  }

  const agentLabel = agent?.name ?? "Your agent";
  return (
    <Shell>
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-2xl px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-slate-900">
              {agentLabel}
            </span>
            {room && (
              <Badge
                tone={
                  room.status === "open"
                    ? "green"
                    : room.status === "waiting"
                      ? "amber"
                      : "slate"
                }
              >
                {room.status === "open"
                  ? "Connected"
                  : room.status === "waiting"
                    ? "Agent not joined yet"
                    : "Ended"}
              </Badge>
            )}
            {room && active && (
              <span className="ml-auto text-xs text-slate-500">
                Ends in{" "}
                <strong className="font-mono">
                  {formatRemaining(new Date(room.expiresAt).getTime() - now)}
                </strong>
              </span>
            )}
          </div>
          {room && active && (
            <div className="mt-2 flex flex-wrap gap-2">
              {room.extendable && (
                <Button
                  size="sm"
                  loading={busy === "extend"}
                  onClick={() =>
                    void act(
                      "extend",
                      async () => void (await api.extend(session.token)),
                    )
                  }
                >
                  Extend
                </Button>
              )}
              <Button
                size="sm"
                loading={busy === "agent"}
                onClick={() => {
                  const replace = agent?.claimed ?? false;
                  if (
                    replace &&
                    !window.confirm(
                      "Replace the agent? The agent there now is cut off, and you get a new link for an agent to join.",
                    )
                  ) {
                    return;
                  }
                  void act("agent", async () =>
                    setInvite(
                      await api.invite(session.token, agentSlot, replace),
                    ),
                  );
                }}
              >
                {agent?.claimed ? "Replace agent" : "New agent link"}
              </Button>
              <Button
                size="sm"
                variant="danger"
                loading={busy === "end"}
                onClick={() => {
                  if (!window.confirm("End this room? The agent is cut off.")) {
                    return;
                  }
                  void act(
                    "end",
                    async () => void (await api.close(session.token)),
                  );
                }}
              >
                End room
              </Button>
            </div>
          )}
          {room?.purpose && (
            <p className="mt-2 text-xs text-slate-600">
              <span className="font-medium">Purpose: </span>
              {room.purpose}
            </p>
          )}
        </div>
      </div>

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-4">
        {invite && (
          <AgentInvite
            invite={invite}
            room={room}
            onDone={() => setInvite(null)}
          />
        )}
        {(error || feed.error) && (
          <p role="alert" className="mb-3 text-sm text-red-600">
            {error ?? feed.error}
          </p>
        )}
        {room && feed.messages.length === 0 && (
          <p className="py-12 text-center text-sm text-slate-500">
            {agent?.claimed
              ? "Say hello, or tell your agent what to do."
              : "Waiting for your agent to join. You can already write."}
          </p>
        )}
        <ol className="space-y-3" aria-label="Messages">
          {feed.messages.map((m) => (
            <Bubble
              key={m.id}
              message={m}
              mine={m.from === session.slot}
              label={agentLabel}
            />
          ))}
        </ol>
        <div ref={bottom} />
      </main>

      {active && (
        <form
          className="sticky bottom-0 border-t border-slate-200 bg-white"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <div className="mx-auto flex max-w-2xl items-end gap-2 px-4 py-3">
            <label htmlFor="phone-message" className="sr-only">
              Message
            </label>
            <textarea
              id="phone-message"
              value={text}
              rows={2}
              onChange={(e) => setText(e.target.value)}
              placeholder="Message or instruction for your agent"
              className="min-w-0 flex-1 resize-none rounded-lg border-0 px-3 py-2 text-sm text-slate-900 ring-1 ring-slate-300 focus:ring-2 focus:ring-indigo-600 focus:outline-none"
            />
            <Button type="submit" variant="primary" loading={sending}>
              Send
            </Button>
          </div>
        </form>
      )}
    </Shell>
  );
}

function Bubble({
  message,
  mine,
  label,
}: {
  message: AgentMessageDto;
  mine: boolean;
  label: string;
}) {
  return (
    <li className={`flex ${mine ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[88%] min-w-0 rounded-2xl px-3.5 py-2.5 shadow-sm ring-1 ${
          mine
            ? "rounded-tr-sm bg-indigo-600 text-white ring-indigo-600"
            : "rounded-tl-sm bg-white text-slate-800 ring-slate-200"
        }`}
      >
        <div
          className={`mb-0.5 text-[11px] ${mine ? "text-indigo-100" : "text-slate-400"}`}
        >
          {mine ? "You" : label} ·{" "}
          <time dateTime={message.sentAt}>
            {new Date(message.sentAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </time>
        </div>
        {/* Agent text is shown as text, never HTML. */}
        <pre className="font-sans text-sm leading-6 break-words whitespace-pre-wrap">
          {message.text}
        </pre>
      </div>
    </li>
  );
}

/** A new link for the agent seat, with the message to paste into the agent. */
function AgentInvite({
  invite,
  room,
  onDone,
}: {
  invite: AgentInviteResponse;
  room: AgentRoomDto | null;
  onDone(): void;
}) {
  const [copied, setCopied] = useState(false);
  const prompt = agentPrompt(invite.url, room?.purpose ?? null, "phone");
  return (
    <section
      aria-label="New agent link"
      className="mb-4 rounded-xl bg-white p-4 shadow-sm ring-2 ring-indigo-400"
    >
      <p className="text-sm font-semibold text-slate-900">
        New link for your agent
      </p>
      <p className="mt-1 text-xs text-slate-500">
        Send this to your agent (paste it into its chat). It works once.
      </p>
      <pre className="mt-2 rounded-md bg-slate-50 px-3 py-2 font-sans text-xs break-words whitespace-pre-wrap text-slate-700 ring-1 ring-slate-200">
        {prompt}
      </pre>
      <div className="mt-3 flex gap-2">
        <Button
          size="sm"
          variant="primary"
          onClick={() => {
            void navigator.clipboard?.writeText(prompt).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            });
          }}
        >
          {copied ? "Copied" : "Copy message for agent"}
        </Button>
        {"share" in navigator && (
          <Button
            size="sm"
            onClick={() =>
              void navigator.share({ text: prompt }).catch(() => {})
            }
          >
            Share
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={onDone}>
          Done
        </Button>
      </div>
    </section>
  );
}
