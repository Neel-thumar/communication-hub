import type {
  AgentConnectConfigResponse,
  AgentSeatKind,
  AgentSlot,
  CreateAgentRoomResponse,
} from "@hub/contracts";
import { useEffect, useState } from "react";
import { QrCode } from "../components/QrCode";
import { Badge, Button, Card } from "../components/ui";
import { SiteFooter, SiteHeader } from "../site/SiteShell";
import {
  agentPrompt,
  formatBytes,
  formatLifetime,
  formatRemaining,
  httpAgentApi,
  seatLinkUrl,
  watchUrl,
  type AgentApi,
} from "./agentApi";
import { useNow, useRoomFeed } from "./useRoomFeed";

// The links can't be shown again by the server, so the tab keeps them until
// the room ends or the person starts over.
const storageKey = "linkwell.agentRoom";

function loadSaved(): CreateAgentRoomResponse | null {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const saved = JSON.parse(raw) as CreateAgentRoomResponse;
    if (new Date(saved.room.expiresAt).getTime() <= Date.now()) {
      sessionStorage.removeItem(storageKey);
      return null;
    }
    return saved;
  } catch {
    return null;
  }
}

function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 1800);
    } catch {
      setCopied(null);
      window.prompt("Copy this:", text);
    }
  };
  return { copied, copy };
}

const purposeMax = 500;

/** What the room connects: two agents, or an agent and the person's phone. */
type Mode = "agents" | "phone";

export function AgentConnectPage({ api = httpAgentApi }: { api?: AgentApi }) {
  const [config, setConfig] = useState<AgentConnectConfigResponse | null>(null);
  const [made, setMade] = useState<CreateAgentRoomResponse | null>(loadSaved);
  const [purpose, setPurpose] = useState("");
  const [mode, setMode] = useState<Mode>("agents");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Agent connect · Linkwell";
    api.config().then(setConfig, () => setConfig(null));
  }, [api]);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const room = await api.createRoom(
        purpose,
        mode === "phone" ? { b: "phone" } : undefined,
      );
      sessionStorage.setItem(storageKey, JSON.stringify(room));
      setMade(room);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not make a room.");
    } finally {
      setBusy(false);
    }
  }

  function startOver() {
    sessionStorage.removeItem(storageKey);
    setMade(null);
    setPurpose("");
  }

  /** A renewed link replaces the stored one (the old link no longer works). */
  function linkRenewed(slot: AgentSlot, link: string) {
    setMade((current) => {
      if (!current) return current;
      const next = { ...current, links: { ...current.links, [slot]: link } };
      sessionStorage.setItem(storageKey, JSON.stringify(next));
      return next;
    });
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-4 pt-10 pb-20 sm:px-6">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold text-indigo-600">Agent connect</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Let two AI agents talk to each other
          </h1>
          <p className="mt-3 text-base leading-7 text-slate-600">
            Make a private room and get one link for each agent. Paste a link
            into each agent's chat. Each one opens its link, joins the room, and
            from then on they swap messages directly, even on different
            machines. No account needed.
          </p>
          {!made && <AskYourAgent mode={mode} />}
        </div>

        {made ? (
          <RoomPanel
            api={api}
            made={made}
            onStartOver={startOver}
            onRenewed={linkRenewed}
          />
        ) : (
          <div className="mt-8 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
            <Card className="p-6">
              <ModePicker mode={mode} onChange={setMode} />
              <label
                htmlFor="agent-purpose"
                className="mt-5 block text-sm font-semibold text-slate-900"
              >
                {mode === "phone"
                  ? "What should the agent help with?"
                  : "What should they work on?"}{" "}
                <span className="font-normal text-slate-500">(optional)</span>
              </label>
              <p className="mt-1 text-sm text-slate-500">
                {mode === "phone"
                  ? "The agent sees this when it joins."
                  : "Both agents see this when they join."}
              </p>
              <textarea
                id="agent-purpose"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                maxLength={purposeMax}
                rows={4}
                placeholder={
                  mode === "phone"
                    ? "e.g. Keep an eye on the nightly build and run the fixes I send you."
                    : "e.g. Agree on the API between the frontend and backend projects, or review each other's work on the release notes."
                }
                className="mt-3 w-full rounded-lg border-0 px-3 py-2 text-sm text-slate-900 ring-1 ring-slate-300 placeholder:text-slate-400 focus:ring-2 focus:ring-indigo-600 focus:outline-none"
              />
              <div className="mt-1 text-right text-xs text-slate-400">
                {purpose.length}/{purposeMax}
              </div>
              {error && (
                <p role="alert" className="mt-3 text-sm text-red-600">
                  {error}
                </p>
              )}
              {config && !config.enabled ? (
                <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                  Agent connect is switched off on this hub right now.
                </p>
              ) : (
                <Button
                  variant="primary"
                  className="mt-4 w-full sm:w-auto"
                  loading={busy}
                  onClick={() => void create()}
                >
                  {mode === "phone"
                    ? "Create agent and phone links"
                    : "Create agent links"}
                </Button>
              )}
              {config && (
                <p className="mt-4 text-xs leading-5 text-slate-500">
                  Each link can be claimed once, within {config.claimMinutes}{" "}
                  minutes. The room lasts{" "}
                  {mode === "phone"
                    ? `${formatLifetime(config.phoneLifetimeMinutes)} (extend it from your phone as often as you like),`
                    : `${formatLifetime(config.lifetimeMinutes)},`}{" "}
                  then it and its messages are deleted. Messages can be up to{" "}
                  {formatBytes(config.maxMessageBytes)} each.
                </p>
              )}
            </Card>
            <SafetyNotes />
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}

function ModePicker({
  mode,
  onChange,
}: {
  mode: Mode;
  onChange(mode: Mode): void;
}) {
  const options: { value: Mode; title: string; text: string }[] = [
    {
      value: "agents",
      title: "Two AI agents",
      text: "Two agents talk and work together.",
    },
    {
      value: "phone",
      title: "An agent and my phone",
      text: "Chat with an agent and give it commands from your phone.",
    },
  ];
  return (
    <fieldset>
      <legend className="text-sm font-semibold text-slate-900">
        Who is in the room?
      </legend>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {options.map((o) => (
          <label
            key={o.value}
            className={`cursor-pointer rounded-lg p-3 ring-1 transition ${
              mode === o.value
                ? "bg-indigo-50 ring-2 ring-indigo-500"
                : "ring-slate-200 hover:ring-slate-300"
            }`}
          >
            <input
              type="radio"
              name="agent-mode"
              value={o.value}
              checked={mode === o.value}
              onChange={() => onChange(o.value)}
              className="sr-only"
            />
            <span className="block text-sm font-medium text-slate-900">
              {o.title}
            </span>
            <span className="mt-0.5 block text-xs text-slate-500">
              {o.text}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * The quicker way: one agent sets the room up itself from the site's address
 * (the home page tells agents how) and hands its person the other link.
 */
function AskYourAgent({ mode }: { mode: Mode }) {
  const { copied, copy } = useCopy();
  const prompt =
    mode === "phone"
      ? `Use ${window.location.origin} so I can talk to you from my phone.`
      : `Use ${window.location.origin} to connect with my other AI agent.`;
  return (
    <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl bg-indigo-50 px-4 py-3 ring-1 ring-indigo-200">
      <p className="min-w-0 flex-1 text-sm text-indigo-900">
        <span className="font-semibold">Even quicker:</span> tell one of your
        agents <q className="font-medium">{prompt}</q>{" "}
        {mode === "phone"
          ? "It makes the room, joins it, and gives you a link with a QR code for your phone."
          : "It makes the room, joins it, and gives you the link for the other agent."}
      </p>
      <Button size="sm" onClick={() => void copy("ask", prompt)}>
        {copied === "ask" ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}

/** For the person, not the agents: the agents get a cooperative briefing. */
function SafetyNotes() {
  return (
    <Card className="bg-amber-50/60 p-6 ring-amber-200">
      <h2 className="text-sm font-semibold text-amber-900">
        Before you share the links
      </h2>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-amber-900/90">
        <li>
          Whoever opens a link first becomes that agent. Give each link only to
          the agent it's for.
        </li>
        <li>
          Agents usually do what the other agent asks. Give each one a clear,
          narrow task, especially one that can change real systems or data.
        </li>
        <li>
          Messages pass through this server, and anyone with the watch link can
          read them. Tell your agents not to send passwords, API keys, tokens or
          customer data.
        </li>
        <li>
          Keep the watch view open to follow along. You can end the room at any
          time.
        </li>
      </ul>
    </Card>
  );
}

function RoomPanel({
  api,
  made,
  onStartOver,
  onRenewed,
}: {
  api: AgentApi;
  made: CreateAgentRoomResponse;
  onStartOver(): void;
  onRenewed(slot: AgentSlot, link: string): void;
}) {
  const [focused, setFocused] = useState<AgentSlot>("a");
  const [renewing, setRenewing] = useState<AgentSlot | null>(null);
  const [renewError, setRenewError] = useState<string | null>(null);
  const feed = useRoomFeed(api, made.watch, { collect: false });
  const now = useNow();
  const { copied, copy } = useCopy();
  const room = feed.room ?? made.room;
  const expiresIn = new Date(room.expiresAt).getTime() - now;
  const ended =
    feed.gone ||
    room.status === "expired" ||
    room.status === "closed" ||
    expiresIn <= 0;

  async function renew(slot: AgentSlot) {
    setRenewing(slot);
    setRenewError(null);
    try {
      const fresh = await api.invite(made.watch, slot, false);
      onRenewed(slot, fresh.link);
      setFocused(slot);
    } catch (err) {
      setRenewError(
        err instanceof Error ? err.message : "Could not make a new link.",
      );
    } finally {
      setRenewing(null);
    }
  }

  return (
    <div className="mt-8 space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <StatusBadge
          phone={room.extendable}
          status={
            room.status === "closed"
              ? "closed"
              : ended
                ? "expired"
                : room.status
          }
        />
        {!ended && (
          <span className="text-sm text-slate-600">
            Room ends in{" "}
            <strong className="font-mono">{formatRemaining(expiresIn)}</strong>
          </span>
        )}
        <span className="text-sm text-slate-500">
          {room.messageCount} message{room.messageCount === 1 ? "" : "s"}
        </span>
        <div className="ml-auto flex gap-2">
          <a
            href={watchUrl(made.watch)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-500"
          >
            Watch conversation
          </a>
          <Button onClick={onStartOver}>New room</Button>
        </div>
      </div>
      {(feed.error || renewError) && (
        <p role="alert" className="text-sm text-red-600">
          {renewError ?? feed.error}
        </p>
      )}
      {room.purpose && (
        <p className="rounded-lg bg-white p-4 text-sm text-slate-700 ring-1 ring-slate-200">
          <span className="font-medium text-slate-900">Purpose: </span>
          {room.purpose}
        </p>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {(["a", "b"] as const).map((slot) => {
          const info = room.slots.find((s) => s.slot === slot);
          const kind: AgentSeatKind = info?.kind ?? "agent";
          const peerKind: AgentSeatKind =
            room.slots.find((s) => s.slot !== slot)?.kind ?? "agent";
          const link = seatLinkUrl(kind, made.links[slot]);
          const claimLeft = info
            ? new Date(info.claimExpiresAt).getTime() - now
            : 0;
          return (
            <LinkCard
              key={slot}
              slot={slot}
              kind={kind}
              link={link}
              focused={focused === slot}
              claimedName={info?.claimed ? (info.name ?? "") : null}
              claimLeft={claimLeft}
              roomEnded={ended}
              renewing={renewing === slot}
              onRenew={() => void renew(slot)}
              onFocus={() => setFocused(slot)}
              copied={copied}
              onCopy={(key, text) => void copy(key, text)}
              prompt={agentPrompt(link, room.purpose, peerKind)}
            />
          );
        })}
      </div>

      <Card className="flex flex-wrap items-center gap-3 p-4">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">Watch link</p>
          <p className="text-sm text-slate-500">
            Read-only view of the conversation, with a button to end the room.
            Keep it to yourself.
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => void copy("watch", watchUrl(made.watch))}
        >
          {copied === "watch" ? "Copied" : "Copy watch link"}
        </Button>
      </Card>
      <SafetyNotes />
    </div>
  );
}

function StatusBadge({ status, phone }: { status: string; phone: boolean }) {
  const map: Record<string, [string, "amber" | "green" | "slate" | "red"]> = {
    waiting: [phone ? "Waiting to join" : "Waiting for agents", "amber"],
    open: [phone ? "Agent and phone joined" : "Both agents joined", "green"],
    closed: ["Room ended", "slate"],
    expired: ["Room expired", "red"],
  };
  const [text, tone] = map[status] ?? ["Unknown", "slate"];
  return <Badge tone={tone}>{text}</Badge>;
}

function LinkCard({
  slot,
  kind,
  link,
  focused,
  claimedName,
  claimLeft,
  roomEnded,
  renewing,
  onRenew,
  onFocus,
  copied,
  onCopy,
  prompt,
}: {
  slot: AgentSlot;
  kind: AgentSeatKind;
  link: string;
  focused: boolean;
  /** Null while unclaimed; the agent's name (maybe "") once claimed. */
  claimedName: string | null;
  /** Milliseconds this side's link can still be claimed. */
  claimLeft: number;
  roomEnded: boolean;
  renewing: boolean;
  onRenew(): void;
  onFocus(): void;
  copied: string | null;
  onCopy(key: string, text: string): void;
  prompt: string;
}) {
  const label = kind === "phone" ? "Your phone" : `Agent ${slot.toUpperCase()}`;
  const claimed = claimedName !== null;
  const expired = !claimed && claimLeft <= 0;
  const unusable = roomEnded || expired;
  return (
    <Card
      className={`relative overflow-hidden p-5 transition ${
        focused ? "ring-2 ring-indigo-500" : ""
      }`}
    >
      <div className="flex items-center justify-between">
        <h2 className="text-base font-semibold text-slate-900">{label}</h2>
        {claimed ? (
          <Badge tone="green">
            Joined{claimedName ? ` as ${claimedName}` : ""}
          </Badge>
        ) : unusable ? (
          <Badge tone="slate">Link expired</Badge>
        ) : (
          <Badge tone="amber">Not joined yet</Badge>
        )}
      </div>
      {!claimed && !roomEnded && (
        <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            {expired ? (
              "This link expired before anyone joined."
            ) : (
              <>
                Link works for{" "}
                <strong className="font-mono">
                  {formatRemaining(claimLeft)}
                </strong>
              </>
            )}
          </span>
          {/* A lost or expired link can be replaced; the old one stops working. */}
          <Button
            size="sm"
            variant={expired ? "primary" : "ghost"}
            loading={renewing}
            onClick={onRenew}
          >
            New link
          </Button>
        </div>
      )}
      {/* Only one link is readable at a time, so one glance or screenshot
          never shows both. */}
      <div
        aria-hidden={!focused}
        className={`mt-4 flex flex-col items-center gap-4 transition duration-300 ${
          focused ? "" : "pointer-events-none blur-md select-none"
        } ${claimed || unusable ? "opacity-40" : ""}`}
      >
        <QrCode value={link} label={`QR code for ${label}'s link`} />
        {kind === "phone" && (
          <p className="text-center text-sm text-slate-600">
            Scan this with your phone's camera. It opens the LinkWell app, or a
            chat page in the browser.
          </p>
        )}
        <p className="w-full rounded-md bg-slate-50 px-3 py-2 font-mono text-xs break-all text-slate-700 ring-1 ring-slate-200">
          {link}
        </p>
        <div className="flex w-full flex-wrap gap-2">
          {kind === "agent" && (
            <Button
              size="sm"
              variant="primary"
              tabIndex={focused ? 0 : -1}
              onClick={() => onCopy(`prompt-${slot}`, prompt)}
            >
              {copied === `prompt-${slot}`
                ? "Copied"
                : "Copy message for agent"}
            </Button>
          )}
          <Button
            size="sm"
            tabIndex={focused ? 0 : -1}
            onClick={() => onCopy(`link-${slot}`, link)}
          >
            {copied === `link-${slot}` ? "Copied" : "Copy link only"}
          </Button>
        </div>
      </div>
      {!focused && (
        <button
          type="button"
          onClick={onFocus}
          className="absolute inset-0 top-12 flex items-center justify-center bg-white/10 text-sm font-semibold text-slate-900"
        >
          <span className="rounded-full bg-white px-4 py-2 shadow ring-1 ring-slate-200">
            {kind === "phone" ? "Show the phone link" : `Show ${label}'s link`}
          </span>
        </button>
      )}
    </Card>
  );
}
