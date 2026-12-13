import { useEffect, useMemo, useState, type ReactNode } from "react";
import { CopyButton } from "../components/CopyButton";
import { Modal } from "../components/dialogs";
import { decryptText, encryptText, generateKey } from "../lib/crypto";
import { Callout, Code, H1, Lead, Pre, Section } from "./parts";
import { buildPrompt, ideas, tiers, type Idea, type Tier } from "./ideas";

// Full literal class strings so Tailwind keeps them.
const tierStyle: Record<Tier, { badge: string; tile: string; dot: string }> = {
  quick: {
    badge: "bg-emerald-50 text-emerald-700 ring-emerald-200",
    tile: "bg-emerald-50 ring-emerald-100",
    dot: "bg-emerald-500",
  },
  weekend: {
    badge: "bg-indigo-50 text-indigo-700 ring-indigo-200",
    tile: "bg-indigo-50 ring-indigo-100",
    dot: "bg-indigo-500",
  },
  ambitious: {
    badge: "bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-200",
    tile: "bg-fuchsia-50 ring-fuchsia-100",
    dot: "bg-fuchsia-500",
  },
};

const tierTitle = (t: Tier) => tiers.find((x) => x.id === t)!.title;

const link = "text-indigo-700 underline";

function TierBadge({ tier }: { tier: Tier }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${tierStyle[tier].badge}`}
    >
      <span className={`size-1.5 rounded-full ${tierStyle[tier].dot}`} />
      {tierTitle(tier)}
    </span>
  );
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 transition ${
        active
          ? "bg-slate-900 text-white ring-slate-900"
          : "bg-white text-slate-700 ring-slate-200 hover:ring-slate-400"
      }`}
    >
      {children}
    </button>
  );
}

function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2 text-sm text-slate-700"
    >
      <span
        className={`relative h-5 w-9 rounded-full transition-colors ${
          checked ? "bg-indigo-600" : "bg-slate-300"
        }`}
      >
        <span
          className={`absolute top-0.5 size-4 rounded-full bg-white shadow transition-[left] ${
            checked ? "left-4.5" : "left-0.5"
          }`}
        />
      </span>
      {label}
    </button>
  );
}

function IdeaCard({ idea, onOpen }: { idea: Idea; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex h-full animate-pop-in flex-col rounded-2xl border border-slate-200 bg-white p-5 text-left transition duration-200 hover:-translate-y-1 hover:border-indigo-300 hover:shadow-lg focus-visible:-translate-y-1"
    >
      <span className="flex items-start justify-between gap-3">
        <span
          aria-hidden
          className={`grid size-11 place-items-center rounded-xl text-2xl ring-1 transition-transform group-hover:scale-110 ${tierStyle[idea.tier].tile}`}
        >
          {idea.icon}
        </span>
        <span className="flex flex-col items-end gap-1">
          <TierBadge tier={idea.tier} />
          {idea.encrypt && (
            <span className="text-[11px] text-slate-500">🔒 can encrypt</span>
          )}
        </span>
      </span>
      <span className="mt-4 block text-base font-semibold text-slate-900">
        {idea.title}
      </span>
      <span className="mt-1 block flex-1 text-sm leading-6 text-slate-600">
        {idea.pitch}
      </span>
      <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-indigo-700">
        Get the prompt
        <span className="transition-transform group-hover:translate-x-1">
          →
        </span>
      </span>
    </button>
  );
}

const checklist = [
  "I have a device with a channel assigned to it",
  "I issued a token with channel:read and channel:publish",
  "The token is in HUB_TOKEN, not in the prompt",
];

function IdeaDetail({
  idea,
  done,
  onToggle,
  onStep,
}: {
  idea: Idea;
  /** Checklist state lives in the gallery so it survives moving between ideas. */
  done: boolean[];
  onToggle: (index: number) => void;
  onStep?: (delta: number) => void;
}) {
  const [encrypt, setEncrypt] = useState(false);
  const prompt = buildPrompt(idea, encrypt && !!idea.encrypt);
  const ready = done.filter(Boolean).length;

  return (
    <div className="space-y-5 text-sm text-slate-700">
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className={`grid size-12 place-items-center rounded-xl text-2xl ring-1 ${tierStyle[idea.tier].tile}`}
        >
          {idea.icon}
        </span>
        <div>
          <TierBadge tier={idea.tier} />
          <p className="mt-1 text-slate-600">{idea.pitch}</p>
        </div>
      </div>

      <div>
        <p className="font-semibold text-slate-900">What you build</p>
        <p className="mt-1 leading-6">{idea.build}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {idea.uses.map((u) => (
            <span
              key={u}
              className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-700"
            >
              {u}
            </span>
          ))}
        </div>
      </div>

      <fieldset className="rounded-xl border border-slate-200 p-3">
        <legend className="px-1 font-semibold text-slate-900">
          Before you start{" "}
          <span className="font-normal text-slate-500">
            ({ready} of {checklist.length})
          </span>
        </legend>
        <div className="mb-2 h-1 overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-emerald-500 transition-[width] duration-300"
            style={{ width: `${(ready / checklist.length) * 100}%` }}
          />
        </div>
        {checklist.map((item, i) => (
          <label
            key={item}
            className="flex cursor-pointer items-center gap-2 py-1"
          >
            <input
              type="checkbox"
              checked={done[i]}
              onChange={() => onToggle(i)}
              className="size-4 accent-emerald-600"
            />
            <span className={done[i] ? "text-slate-400 line-through" : ""}>
              {item}
            </span>
          </label>
        ))}
        {ready === checklist.length && (
          <p className="mt-1 animate-pop-in text-emerald-700">
            All set. Copy the prompt below.
          </p>
        )}
      </fieldset>

      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold text-slate-900">Prompt for your agent</p>
          {idea.encrypt && (
            <Switch
              checked={encrypt}
              onChange={setEncrypt}
              label="Add end-to-end encryption"
            />
          )}
        </div>
        <Pre label="paste into Claude Code, Codex, Cursor…">{prompt}</Pre>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
        {onStep ? (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onStep(-1)}
              className="rounded-lg px-2.5 py-1.5 text-xs text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
            >
              ← Previous idea
            </button>
            <button
              type="button"
              onClick={() => onStep(1)}
              className="rounded-lg px-2.5 py-1.5 text-xs text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
            >
              Next idea →
            </button>
          </div>
        ) : (
          <span />
        )}
        <CopyButton value={prompt} label="Copy prompt" size="md" />
      </div>
    </div>
  );
}

/** `#idea-<id>` in the address opens that idea, so a card can be shared. */
function hashIdea() {
  if (typeof window === "undefined") return null;
  const id = window.location.hash.replace(/^#idea-/, "");
  return ideas.some((i) => i.id === id) ? id : null;
}

function Gallery() {
  const [query, setQuery] = useState("");
  const [tier, setTier] = useState<Tier | "all">("all");
  const [encOnly, setEncOnly] = useState(false);
  const [openId, setOpenId] = useState<string | null>(hashIdea);
  const [done, setDone] = useState<boolean[]>(checklist.map(() => false));

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ideas.filter(
      (i) =>
        (tier === "all" || i.tier === tier) &&
        (!encOnly || i.encrypt) &&
        (!q ||
          [i.title, i.pitch, i.build, ...i.uses]
            .join(" ")
            .toLowerCase()
            .includes(q)),
    );
  }, [query, tier, encOnly]);

  useEffect(() => {
    const { hash, pathname, search } = window.location;
    // Leave other anchors (#encrypt, #how) alone.
    if (!openId && !hash.startsWith("#idea-")) return;
    const url = openId ? `#idea-${openId}` : pathname + search;
    window.history.replaceState(window.history.state, "", url);
  }, [openId]);

  const open = ideas.find((i) => i.id === openId);
  // Step through what is visible, or through all ideas if the open one is filtered out.
  const pool = open && shown.includes(open) ? shown : ideas;
  function step(delta: number) {
    if (!open) return;
    const at = pool.indexOf(open);
    setOpenId(pool[(at + delta + pool.length) % pool.length]!.id);
  }
  function surprise() {
    const from = shown.length ? shown : ideas;
    setOpenId(from[Math.floor(Math.random() * from.length)]!.id);
  }
  const clear = () => {
    setQuery("");
    setTier("all");
    setEncOnly(false);
  };

  return (
    <>
      <div className="sticky top-20 z-10 -mx-2 space-y-3 rounded-2xl bg-white/90 p-2 backdrop-blur">
        <div className="flex flex-wrap gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search ideas: phone, agent, Pi, game…"
            aria-label="Search ideas"
            className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-indigo-400"
          />
          <button
            type="button"
            onClick={surprise}
            className="rounded-xl bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-indigo-700 active:scale-95"
          >
            🎲 Surprise me
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Chip active={tier === "all"} onClick={() => setTier("all")}>
            All {ideas.length}
          </Chip>
          {tiers.map((t) => (
            <Chip
              key={t.id}
              active={tier === t.id}
              onClick={() => setTier(t.id)}
            >
              {t.title} {ideas.filter((i) => i.tier === t.id).length}
            </Chip>
          ))}
          <span className="mx-1 h-5 w-px bg-slate-200" />
          <Chip active={encOnly} onClick={() => setEncOnly(!encOnly)}>
            🔒 Can encrypt
          </Chip>
        </div>
      </div>

      <p className="text-xs text-slate-500" aria-live="polite">
        {shown.length === ideas.length
          ? `${ideas.length} ideas. ${tiers.map((t) => `${t.title}: ${t.hint.toLowerCase()}`).join(" ")}`
          : `Showing ${shown.length} of ${ideas.length}.`}
      </p>

      {shown.length ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {shown.map((i) => (
            <IdeaCard key={i.id} idea={i} onOpen={() => setOpenId(i.id)} />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center">
          <p className="text-slate-600">No idea matches that yet.</p>
          <button
            type="button"
            onClick={clear}
            className="mt-2 text-sm font-medium text-indigo-700 hover:underline"
          >
            Clear filters
          </button>
        </div>
      )}

      {open && (
        <Modal title={open.title} onClose={() => setOpenId(null)} wide>
          <IdeaDetail
            key={open.id}
            idea={open}
            done={done}
            onToggle={(i) =>
              setDone((d) => d.map((v, j) => (j === i ? !v : v)))
            }
            onStep={step}
          />
        </Modal>
      )}
    </>
  );
}

const steps = [
  {
    icon: "🔑",
    title: "Get a token",
    text: "Make a device, give it a channel, and issue a token with read and publish.",
  },
  {
    icon: "🧭",
    title: "Pick an idea",
    text: "Filter below, or let “Surprise me” choose. Each card opens its prompt.",
  },
  {
    icon: "🤖",
    title: "Hand it to your agent",
    text: "Paste the prompt. It reads /llms.txt and builds the rest itself.",
  },
];

/** Real AES-256-GCM in the browser: shows what Linkwell stores versus what people read. */
function EncryptDemo() {
  const [key, setKey] = useState(generateKey);
  const [text, setText] = useState("Meet at 7, bring the charger");
  const [sealed, setSealed] = useState("");
  const [opened, setOpened] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const env = await encryptText(key, text || " ");
        const back = await decryptText(key, env);
        if (live) {
          setSealed(env);
          setOpened(back);
        }
      } catch {
        if (live) setSealed("");
      }
    })();
    return () => {
      live = false;
    };
  }, [key, text]);

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200">
      <div className="grid gap-px bg-slate-200 md:grid-cols-3">
        <div className="bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            📱 Your device types
          </p>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, 200))}
            rows={3}
            aria-label="Message to encrypt"
            className="mt-2 w-full resize-none rounded-lg border border-slate-200 p-2 text-sm outline-none focus:border-indigo-400"
          />
        </div>
        <div className="bg-slate-900 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            ☁️ Linkwell stores
          </p>
          <p className="mt-2 break-all font-mono text-[11px] leading-5 text-emerald-300">
            {sealed || "…"}
          </p>
        </div>
        <div className="bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            💻 Your other device reads
          </p>
          <p className="mt-2 text-sm text-slate-900">{opened ?? "…"}</p>
          <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
            🕵️ Anyone without the key
          </p>
          <p className="mt-1 text-sm italic text-slate-400">
            Encrypted message
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-4 py-2 text-xs text-slate-600">
        <span>
          Key (made in this tab, never sent):{" "}
          <span className="font-mono">{key.slice(0, 10)}…</span>
        </span>
        <button
          type="button"
          onClick={() => setKey(generateKey())}
          className="font-medium text-indigo-700 hover:underline"
        >
          New key
        </button>
      </div>
    </div>
  );
}

export function IdeasDoc() {
  return (
    <>
      <H1>Project ideas</H1>
      <Lead>
        Things you can build with a Linkwell account, a device token and an AI
        coding agent. Each idea comes with a prompt you paste into your agent.
        The app is yours; Linkwell only carries the messages.
      </Lead>

      <Section id="how" title="Three steps from idea to app">
        <ol className="grid gap-3 sm:grid-cols-3">
          {steps.map((s, i) => (
            <li
              key={s.title}
              className="relative rounded-2xl border border-slate-200 bg-gradient-to-b from-slate-50 to-white p-4"
            >
              <span className="absolute right-4 top-3 text-3xl font-bold text-slate-200">
                {i + 1}
              </span>
              <span aria-hidden className="text-2xl">
                {s.icon}
              </span>
              <p className="mt-2 font-semibold text-slate-900">{s.title}</p>
              <p className="mt-1 text-slate-600">{s.text}</p>
            </li>
          ))}
        </ol>
        <p>
          New to the console? The{" "}
          <a className={link} href="/docs/guide">
            user guide
          </a>{" "}
          covers devices, channels and tokens. An agent cannot create its own
          access, so you stay in control of what each one can reach.
        </p>
      </Section>

      <Section id="browse" title="Pick a project">
        <Gallery />
      </Section>

      <Section id="encrypt" title="Encrypting your own chats">
        <p>
          Linkwell relays whatever fits the channel rules, so you decide how to
          protect it. Encrypt on your own devices before sending and the server
          only ever stores ciphertext. We never create, store or ask for keys:
          your devices agree a key themselves (a passphrase typed on both, or a
          QR code shown once) and keep it in an environment variable or a secret
          store. Try it, this runs for real in your browser:
        </p>
        <EncryptDemo />
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
            <p className="font-semibold text-emerald-900">Hidden from us</p>
            <ul className="mt-1 list-disc pl-5 text-emerald-900">
              <li>Message text and JSON contents</li>
              <li>Your key</li>
            </ul>
          </div>
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
            <p className="font-semibold text-amber-900">Still visible to us</p>
            <ul className="mt-1 list-disc pl-5 text-amber-900">
              <li>Which device sent it, when, and in which channel</li>
              <li>How large it is</li>
            </ul>
          </div>
        </div>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            Use a standard AEAD cipher such as AES-256-GCM with a fresh random
            nonce for every message. Do not invent your own crypto.
          </li>
          <li>
            The channel setting <Code>encrypted</Code> and the <Code>enc1</Code>{" "}
            envelope are an optional convention that makes the server refuse
            plaintext by mistake. The recipe and a JavaScript example are in the{" "}
            <a className={link} href="/docs/api#encryption">
              API reference
            </a>
            .
          </li>
          <li>
            An agent can read encrypted messages only if you give it the key,
            which makes it a member of the room.
          </li>
        </ul>
        <Callout tone="warn" title="Honest limits">
          <p>
            A lost key means those messages cannot be read again, and anyone who
            holds the key can read everything encrypted with it. Encrypted
            content cannot be searched or summarised by the server.
          </p>
        </Callout>
      </Section>
    </>
  );
}
