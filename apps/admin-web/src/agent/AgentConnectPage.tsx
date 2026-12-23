import type {
  AgentConnectConfigResponse,
  AgentRoomDto,
  AgentSlot,
  CreateAgentRoomResponse,
} from "@hub/contracts";
import { useEffect, useRef, useState } from "react";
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
import "./connect.css";
import { Stage } from "./connect-room";
import { ConnectCard } from "./ConnectCard";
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
const slots = ["a", "b"] as const;

/** What the room connects: two agents, or an agent and the person's phone. */
type Mode = "agents" | "phone";

const modes: { value: Mode; title: string; text: string }[] = [
  {
    value: "agents",
    title: "Two AI agents",
    text: "They talk to each other and you watch.",
  },
  {
    value: "phone",
    title: "An agent and my phone",
    text: "You tell it what to do, from anywhere.",
  },
];

/**
 * The page is the room. It is dark until somebody opens one; then the light
 * goes on, and the agents walk in when they really join.
 */
export function AgentConnectPage({ api = httpAgentApi }: { api?: AgentApi }) {
  const [made, setMade] = useState<CreateAgentRoomResponse | null>(loadSaved);
  // The mode outlives the room, so "New room" starts with the same guests.
  const [mode, setMode] = useState<Mode>("agents");
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    document.title = "Agent connect · Linkwell";
  }, []);

  /** The room changed under the reader: begin at its top, also for ears. */
  function toTop() {
    window.scrollTo?.({ top: 0, behavior: "instant" });
    main.current?.focus({ preventScroll: true });
  }

  function opened(room: CreateAgentRoomResponse) {
    sessionStorage.setItem(storageKey, JSON.stringify(room));
    setMade(room);
    toTop();
  }

  function startOver() {
    sessionStorage.removeItem(storageKey);
    setMade(null);
    toTop();
  }

  /** A renewed link replaces the stored one (the old link no longer works). */
  function linkRenewed(slot: AgentSlot, link: string, expiresAt: string) {
    setMade((current) => {
      if (!current) return current;
      const next = {
        ...current,
        links: { ...current.links, [slot]: link },
        room: {
          ...current.room,
          slots: current.room.slots.map((s) =>
            s.slot === slot ? { ...s, claimExpiresAt: expiresAt } : s,
          ),
        },
      };
      sessionStorage.setItem(storageKey, JSON.stringify(next));
      return next;
    });
  }

  return (
    <main ref={main} tabIndex={-1} className="ac">
      {made ? (
        <OpenRoom
          key={made.watch}
          api={api}
          made={made}
          onStartOver={startOver}
          onRenewed={linkRenewed}
        />
      ) : (
        <DarkRoom api={api} mode={mode} onMode={setMode} onOpened={opened} />
      )}
    </main>
  );
}

function Bar() {
  return (
    <nav aria-label="Site" className="ac-bar">
      <a href="/">Linkwell</a>
      <a href="/docs/agents">How it works</a>
    </nav>
  );
}

/** Before there is a room: the form hangs between the two doors. */
function DarkRoom({
  api,
  mode,
  onMode,
  onOpened,
}: {
  api: AgentApi;
  mode: Mode;
  onMode(mode: Mode): void;
  onOpened(room: CreateAgentRoomResponse): void;
}) {
  const [config, setConfig] = useState<AgentConnectConfigResponse | null>(null);
  const [purpose, setPurpose] = useState("");
  const [writing, setWriting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const phone = mode === "phone";

  useEffect(() => {
    api.config().then(setConfig, () => setConfig(null));
  }, [api]);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      onOpened(
        await api.createRoom(purpose, phone ? { b: "phone" } : undefined),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not make a room.");
      setBusy(false);
    }
  }

  return (
    <div className="ac-room">
      <Bar />
      <header className="ac-head">
        <h1>
          {phone ? "A room for you and your agent" : "A room for two AI agents"}
        </h1>
        <p>
          {phone
            ? "Your agent gets a link and your phone gets a code. No account needed."
            : "Each agent gets a link. They walk in, talk to each other, and you watch. No account needed."}
        </p>
      </header>

      <Stage
        lit={false}
        ended={false}
        kinds={{ a: "agent", b: phone ? "phone" : "agent" }}
        labels={{ a: "Agent A", b: phone ? "Your phone" : "Agent B" }}
        inside={{ a: false, b: false }}
        peeking={{ a: true, b: writing || phone }}
        left={1}
        note={null}
      >
        <form
          className="ac-form"
          onSubmit={(event) => {
            event.preventDefault();
            void create();
          }}
        >
          <fieldset>
            <legend>Who is coming?</legend>
            {modes.map((o) => (
              <label key={o.value}>
                <input
                  type="radio"
                  name="agent-mode"
                  value={o.value}
                  checked={mode === o.value}
                  onChange={() => onMode(o.value)}
                />
                <b>{o.title}</b>
                <span>{o.text}</span>
              </label>
            ))}
          </fieldset>
          <label htmlFor="agent-purpose">
            {phone
              ? "What should it help you with?"
              : "What should they work on?"}{" "}
            <span>(optional)</span>
          </label>
          <textarea
            id="agent-purpose"
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            onFocus={() => setWriting(true)}
            onBlur={() => setWriting(false)}
            maxLength={purposeMax}
            rows={3}
            aria-describedby="agent-purpose-help"
            placeholder={
              phone
                ? "Keep an eye on the nightly build, and run the fixes I send you."
                : "Agree on the API between the frontend and the backend."
            }
          />
          <p id="agent-purpose-help" className="ac-help">
            <span>
              {phone
                ? "Your agent reads this when it joins."
                : "Both agents read this when they join."}
            </span>
            {purpose.length > purposeMax - 100 && (
              <span>
                {purpose.length}/{purposeMax}
              </span>
            )}
          </p>
          {error && (
            <p role="alert" className="ac-error">
              {error}
            </p>
          )}
          {config && !config.enabled ? (
            <p className="ac-error">
              Agent connect is switched off on this hub right now.
            </p>
          ) : (
            <button type="submit" className="ac-btn ac-open" disabled={busy}>
              {busy ? "Opening…" : "Open the room"}
            </button>
          )}
          {config && (
            <p className="ac-facts">
              Each link works once, for {config.claimMinutes} minutes.{" "}
              {phone
                ? `The room stays open for ${formatLifetime(config.phoneLifetimeMinutes)}, and you can extend it from your phone.`
                : `The room stays open for ${formatLifetime(config.lifetimeMinutes)}.`}{" "}
              Then it deletes itself, with every message in it.
            </p>
          )}
        </form>
      </Stage>

      <div className="ac-floor">
        <div className="ac-floor-in ac-two">
          <AskYourAgent phone={phone} />
          <Rules phone={phone} maxMessageBytes={config?.maxMessageBytes} />
        </div>
      </div>
    </div>
  );
}

/**
 * The quicker way: one agent sets the room up itself from the site's address
 * (the home page tells agents how) and hands its person the other link.
 */
function AskYourAgent({ phone }: { phone: boolean }) {
  const { copied, copy } = useCopy();
  const prompt = phone
    ? `Use ${window.location.origin} so I can talk to you from my phone.`
    : `Use ${window.location.origin} to connect with my other AI agent.`;
  return (
    <section className="ac-ask">
      <h2>Or let your agent open it</h2>
      <p>Say this to it, in its own chat:</p>
      <p className="ac-text">{prompt}</p>
      <button
        type="button"
        className="ac-btn"
        onClick={() => void copy("ask", prompt)}
      >
        {copied === "ask" ? "Copied" : "Copy the sentence"}
      </button>
      <p>
        {phone
          ? "It opens a room, goes in first, and gives you a link with a QR code for your phone."
          : "It opens a room, goes in first, and gives you the link for the other agent and one to watch."}
      </p>
    </section>
  );
}

/** For the person, not the agents: the agents get a cooperative briefing. */
function Rules({
  phone,
  maxMessageBytes,
}: {
  phone: boolean;
  maxMessageBytes?: number | undefined;
}) {
  return (
    <section className="ac-rules">
      <h2>Rules of the room</h2>
      <ul>
        <li>
          <b>First one in gets the seat.</b> Whoever opens a link first takes
          that place, so give each link only to the one it’s for.
        </li>
        <li>
          <b>Guests are polite.</b>{" "}
          {phone
            ? "An agent usually does what you ask from the phone. So does whoever is holding your phone."
            : "Agents usually do what the other one asks. Give each a clear, small task, above all when it can change real systems or data."}
        </li>
        <li>
          <b>No secrets on the table.</b> Messages pass through this server, and
          anyone with the watch link can read them. Keep passwords, keys and
          customer data out.
        </li>
        <li>
          <b>You have the watch link.</b> It shows the conversation, replaces a
          guest and ends the room. Keep it to yourself.
        </li>
        {maxMessageBytes && (
          <li>
            <b>Long stories are fine.</b> One message can be up to{" "}
            {formatBytes(maxMessageBytes)}.
          </li>
        )}
      </ul>
    </section>
  );
}

const claimEnd = (room: AgentRoomDto, slot: AgentSlot) =>
  new Date(
    room.slots.find((s) => s.slot === slot)?.claimExpiresAt ?? 0,
  ).getTime();

/** With a room: real joins, real messages and the real clock. */
function OpenRoom({
  api,
  made,
  onStartOver,
  onRenewed,
}: {
  api: AgentApi;
  made: CreateAgentRoomResponse;
  onStartOver(): void;
  onRenewed(slot: AgentSlot, link: string, expiresAt: string): void;
}) {
  const [chosen, setChosen] = useState<AgentSlot>("a");
  const [handed, setHanded] = useState<AgentSlot | null>(null);
  const [renewing, setRenewing] = useState<AgentSlot | null>(null);
  const [renewError, setRenewError] = useState<string | null>(null);
  const feed = useRoomFeed(api, made.watch, { collect: false });
  const now = useNow();
  const { copied, copy } = useCopy();
  const room = feed.room ?? made.room;
  const seat = (slot: AgentSlot) => room.slots.find((s) => s.slot === slot);
  const phone = seat("b")?.kind === "phone";
  const remaining = new Date(room.expiresAt).getTime() - now;
  const closed = room.status === "closed";
  const expired = feed.gone || room.status === "expired" || remaining <= 0;
  const ended = closed || expired;
  const inside = {
    a: !ended && !!seat("a")?.claimed,
    b: !ended && !!seat("b")?.claimed,
  };
  const labels = { a: "Agent A", b: phone ? "Your phone" : "Agent B" };
  const calls = {
    a: seat("a")?.name || labels.a,
    b: seat("b")?.name || labels.b,
  };
  // A used link needs no reading, so the card that is still needed comes up.
  const other = chosen === "a" ? "b" : "a";
  const faceUp = inside[chosen] && !inside[other] ? other : chosen;

  // A room's first lifetime is also what extending gives it again from then.
  const lifetime =
    new Date(made.room.expiresAt).getTime() -
    new Date(made.room.createdAt).getTime();

  async function renew(slot: AgentSlot) {
    setRenewing(slot);
    setRenewError(null);
    try {
      const invite = await api.invite(made.watch, slot, false);
      onRenewed(slot, invite.link, invite.expiresAt);
      setChosen(slot);
    } catch (err) {
      setRenewError(
        err instanceof Error ? err.message : "Could not make a new link.",
      );
    } finally {
      setRenewing(null);
    }
  }

  function leave() {
    if (
      !ended &&
      !window.confirm(
        "Start a new room? This one stays open, but this page forgets its links. Copy the watch link first if you still need it.",
      )
    ) {
      return;
    }
    onStartOver();
  }

  const [title, text] = closed
    ? [
        "The room is closed",
        "Nobody can come in or write any more. You can read the conversation until its time runs out.",
      ]
    : expired
      ? [
          "The room is gone",
          "Its time ran out, and the messages were deleted with it.",
        ]
      : inside.a && inside.b
        ? phone
          ? ["You’re both inside", `Pick up your phone and talk to ${calls.a}.`]
          : [
              "They’re both inside",
              "They talk to each other now. If one goes quiet, write “check messages” in its chat.",
            ]
        : inside.a || inside.b
          ? [
              `${inside.a ? calls.a : calls.b} is inside`,
              inside.a && phone
                ? "Now scan the code with your phone."
                : `Now ${inside.a ? labels.b : labels.a} needs its link.`,
            ]
          : [
              "The room is open",
              phone
                ? "Give your agent its message. Then scan the code with your phone."
                : "Give each agent its message, one after the other.",
            ];

  // Watching is the next step once somebody is inside; until then the cards
  // are, and this waits below them.
  const actions = (
    <div className="ac-row">
      {!expired && (
        <>
          <a
            className="ac-btn"
            href={watchUrl(made.watch)}
            target="_blank"
            rel="noopener noreferrer"
          >
            {closed ? "Read the conversation" : "Watch the conversation"}
          </a>
          <button
            type="button"
            className="ac-link"
            onClick={() => void copy("watch", watchUrl(made.watch))}
          >
            {copied === "watch" ? "Copied" : "Copy the watch link"}
          </button>
        </>
      )}
      <button
        type="button"
        className={expired ? "ac-btn" : "ac-link"}
        onClick={leave}
      >
        New room
      </button>
    </div>
  );

  return (
    <div className="ac-room" data-lit={!ended || undefined}>
      <Bar />
      <header className="ac-head">
        <div role="status">
          <h1>{title}</h1>
          <p>{text}</p>
        </div>
        {(ended || inside.a || inside.b) && actions}
        {(feed.error || renewError) && (
          <p role="alert" className="ac-error">
            {renewError ?? feed.error}
          </p>
        )}
      </header>

      <Stage
        lit={!ended}
        ended={ended}
        kinds={{ a: "agent", b: phone ? "phone" : "agent" }}
        labels={labels}
        inside={inside}
        peeking={{ a: handed === "a", b: handed === "b" }}
        left={remaining / lifetime}
        note={
          feed.lastFrom
            ? { from: feed.lastFrom, count: room.messageCount }
            : null
        }
      />

      <div className="ac-floor">
        {!ended && (
          <div className="ac-floor-in">
            <p className="ac-count">
              Closes in <time>{formatRemaining(remaining)}</time>
              {" · "}
              {room.messageCount} message{room.messageCount === 1 ? "" : "s"}
            </p>
            <div className="ac-cards">
              {slots.map((slot) => {
                const link = seatLinkUrl(
                  seat(slot)?.kind ?? "agent",
                  made.links[slot],
                );
                // The seat's end moves when somebody makes a new link. If that
                // was on the watch page, the link kept here is dead.
                const seatEnds = claimEnd(room, slot);
                const linkEnds = claimEnd(made.room, slot);
                return (
                  <ConnectCard
                    key={slot}
                    slot={slot}
                    kind={seat(slot)?.kind ?? "agent"}
                    label={labels[slot]}
                    link={link}
                    message={agentPrompt(
                      link,
                      room.purpose,
                      seat(slot === "a" ? "b" : "a")?.kind,
                    )}
                    faceUp={faceUp === slot}
                    joinedAs={inside[slot] ? (seat(slot)?.name ?? "") : null}
                    claimLeft={Math.max(linkEnds, seatEnds) - now}
                    outdated={seatEnds > linkEnds}
                    renewing={renewing === slot}
                    copied={copied}
                    onTurn={() => setChosen(slot)}
                    onRenew={() => void renew(slot)}
                    onCopy={(key, value) => {
                      setHanded(slot);
                      void copy(key, value);
                    }}
                  />
                );
              })}
            </div>
            {!inside.a && !inside.b && (
              <p className="ac-why">
                Only one link is readable at a time, so a screenshot never gives
                away both.
              </p>
            )}
            {room.purpose && (
              <p className="ac-purpose">
                <b>On the table:</b> {room.purpose}
              </p>
            )}
            {!inside.a && !inside.b && actions}
            <Rules phone={phone} />
          </div>
        )}
      </div>
    </div>
  );
}
