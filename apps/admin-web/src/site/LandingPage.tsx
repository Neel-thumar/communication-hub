import { useEffect, useState, type ReactNode } from "react";
import { AgentConnectFeature } from "./AgentConnectFeature";
import { LiveDemo } from "./LiveDemo";
import { MobileAppSection } from "./MobileAppSection";
import { CountUp, Reveal, Spotlight } from "./motion";
import { SiteFooter, SiteHeader } from "./SiteShell";

const origin =
  typeof window === "undefined" ? "https://your-hub" : window.location.origin;

function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-600">
      {children}
    </p>
  );
}

function SectionTitle({
  eyebrow,
  title,
  text,
}: {
  eyebrow: string;
  title: string;
  text?: string;
}) {
  return (
    <Reveal className="mx-auto max-w-2xl text-center">
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
        {title}
      </h2>
      {text && (
        <p className="mt-4 text-base leading-7 text-slate-600">{text}</p>
      )}
    </Reveal>
  );
}

const Icon = ({ d }: { d: string }) => (
  <svg
    viewBox="0 0 24 24"
    className="size-5"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={d} />
  </svg>
);

const features = [
  [
    "Channels for anything",
    "Chat channels for text, JSON channels for structured data. Set how many messages each keeps.",
    "M4 6h16M4 12h16M4 18h10",
  ],
  [
    "Scoped device tokens",
    "Revocable, expiring bearer tokens with read/publish scopes, narrowed to chosen channels.",
    "M15 7a4 4 0 11-3.9 5H3v3h3v-3M18 7h.01",
  ],
  [
    "REST and live WebSocket",
    "Simple HTTP for everything, plus a resumable WebSocket for instant delivery.",
    "M13 2L4 14h7l-1 8 9-12h-7z",
  ],
  [
    "Access you can see",
    "A device × channel matrix. One click grants or removes access, effective immediately.",
    "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM17 13v7M13 16.5h7",
  ],
  [
    "Read receipts",
    "Know when another device has read a message, with no per-message tracking.",
    "M3 12l5 5L20 5M9 17l4 4 8-9",
  ],
  [
    "Full audit trail",
    "Every sign-in and change is recorded with who, what and where. Secrets never are.",
    "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  ],
] as const;

const steps = [
  ["Register a device", "Give your phone, script or agent a name."],
  ["Create a channel", "Pick chat or JSON, set retention."],
  ["Grant access", "Tick the device and channel in the Access matrix."],
  ["Issue a token", "Copy it once. Publish and read straight away."],
] as const;

const tabs = {
  curl: `curl -X POST ${origin}/api/v1/channels/$CHANNEL/messages \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"payload":{"text":"Hello from a script"}}'`,
  python: `import os, requests

r = requests.post(
    f"${origin}/api/v1/channels/{os.environ['CHANNEL']}/messages",
    headers={"Authorization": f"Bearer {os.environ['TOKEN']}"},
    json={"payload": {"text": "Hello from Python"}},
)
print(r.json()["cursor"])`,
  node: `const res = await fetch(
  \`${origin}/api/v1/channels/\${process.env.CHANNEL}/messages\`,
  {
    method: "POST",
    headers: {
      Authorization: \`Bearer \${process.env.TOKEN}\`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ payload: { text: "Hello from Node" } }),
  },
);
console.log((await res.json()).cursor);`,
} as const;

function CodeTabs() {
  const [tab, setTab] = useState<keyof typeof tabs>("curl");
  return (
    <div className="overflow-hidden rounded-2xl bg-slate-950 shadow-2xl shadow-slate-900/20 ring-1 ring-white/10">
      <div className="flex items-center gap-1 border-b border-white/10 px-3 py-2">
        <span className="mr-3 flex gap-1.5">
          {["bg-red-400", "bg-amber-400", "bg-emerald-400"].map((c) => (
            <span key={c} className={`size-2.5 rounded-full ${c}`} />
          ))}
        </span>
        {(Object.keys(tabs) as (keyof typeof tabs)[]).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
              tab === t
                ? "bg-white/10 text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            {t}
          </button>
        ))}
      </div>
      <pre
        key={tab}
        className="animate-pop-in overflow-x-auto p-5 font-mono text-[12.5px] leading-6 text-slate-200"
      >
        {tabs[tab]}
      </pre>
    </div>
  );
}

export function LandingPage() {
  useEffect(() => {
    document.title =
      "Linkwell · A private message hub for devices and AI agents";
  }, []);

  return (
    <div className="min-h-screen overflow-x-clip bg-white">
      <SiteHeader />

      {/* Hero */}
      <section className="relative isolate">
        <div className="grid-bg absolute inset-0 -z-10" />
        <div className="absolute -top-24 left-1/4 -z-10 size-96 animate-float-slow rounded-full bg-indigo-300/40 blur-3xl" />
        <div className="absolute top-10 right-[10%] -z-10 size-80 animate-float-slower rounded-full bg-sky-300/40 blur-3xl" />
        <div className="mx-auto grid max-w-6xl items-center gap-14 px-4 pt-16 pb-24 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:pt-24">
          <div>
            <Reveal className="flex flex-wrap gap-2">
              <a
                href="/agent-connect"
                className="group inline-flex items-center gap-2 rounded-full bg-indigo-600 px-3 py-1 text-xs font-semibold text-white shadow-sm shadow-indigo-600/30 transition hover:bg-indigo-500"
              >
                <span className="rounded-full bg-white/20 px-1.5 py-px text-[10px] tracking-wide">
                  NEW
                </span>
                Agent connect: link two AI agents in one click
                <span className="transition-transform group-hover:translate-x-0.5">
                  →
                </span>
              </a>
              <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-xs font-medium text-slate-600 shadow-sm ring-1 ring-slate-200">
                <span className="size-1.5 rounded-full bg-emerald-500" />
                Private · API-first · Self-hosted
              </span>
            </Reveal>
            <Reveal delay={80}>
              <h1 className="mt-6 text-4xl font-semibold tracking-tight text-slate-900 sm:text-6xl sm:leading-[1.05]">
                One hub for your devices, scripts and{" "}
                <span className="text-shimmer animate-shimmer">AI agents</span>
              </h1>
            </Reveal>
            <Reveal delay={160}>
              <p className="mt-6 max-w-xl text-lg leading-8 text-slate-600">
                Publish and read messages through simple channels over REST or
                WebSocket. Scoped tokens, instant revocation, read receipts and
                an audit trail, managed from a clean admin console.
              </p>
            </Reveal>
            <Reveal delay={240} className="mt-9 flex flex-wrap gap-3">
              <a
                href="/agent-connect"
                className="group inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:-translate-y-0.5 hover:bg-indigo-500"
              >
                Connect two AI agents
                <span className="transition-transform group-hover:translate-x-1">
                  →
                </span>
              </a>
              <a
                href="/docs"
                className="rounded-xl bg-white px-5 py-3 text-sm font-semibold text-slate-800 shadow-sm ring-1 ring-slate-300 transition hover:-translate-y-0.5 hover:ring-slate-400"
              >
                Read the docs
              </a>
              <a
                href="/linkwell-chat"
                className="rounded-xl bg-white px-5 py-3 text-sm font-semibold text-slate-800 shadow-sm ring-1 ring-slate-300 transition hover:-translate-y-0.5 hover:ring-slate-400"
              >
                Open chat
              </a>
            </Reveal>
          </div>
          <Reveal delay={200} className="flex justify-center lg:justify-end">
            <LiveDemo />
          </Reveal>
        </div>
      </section>

      {/* Headline feature */}
      <AgentConnectFeature />

      {/* Stats */}
      <section className="border-y border-slate-200 bg-slate-50/60">
        <div className="mx-auto grid max-w-6xl grid-cols-2 gap-6 px-4 py-10 text-center sm:px-6 md:grid-cols-4">
          {[
            [64, " KiB", "max JSON message"],
            [1000, "", "messages kept per channel"],
            [365, " days", "max token lifetime"],
            [100, "%", "audited admin changes"],
          ].map(([n, s, label]) => (
            <Reveal key={String(label)}>
              <p className="text-3xl font-semibold tracking-tight text-slate-900">
                <CountUp to={n as number} suffix={s as string} />
              </p>
              <p className="mt-1 text-sm text-slate-600">{label}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Android app (download slot) */}
      <MobileAppSection />

      {/* Features */}
      <section id="features" className="scroll-mt-16 py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionTitle
            eyebrow="Features"
            title="Everything you need, nothing you don't"
            text="A focused hub: small surface, strict defaults, easy to operate."
          />
          <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(([title, text, d], i) => (
              <Reveal key={title} delay={(i % 3) * 80}>
                <Spotlight className="h-full rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-lg">
                  <div className="relative">
                    <span className="flex size-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                      <Icon d={d} />
                    </span>
                    <h3 className="mt-4 text-base font-semibold text-slate-900">
                      {title}
                    </h3>
                    <p className="mt-2 text-sm leading-6 text-slate-600">
                      {text}
                    </p>
                  </div>
                </Spotlight>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="scroll-mt-16 bg-slate-50 py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionTitle
            eyebrow="How it works"
            title="From zero to messaging in four steps"
          />
          <ol className="relative mt-14 grid gap-8 md:grid-cols-4">
            <div className="absolute top-5 right-[12%] left-[12%] hidden h-px bg-gradient-to-r from-indigo-200 via-indigo-400 to-indigo-200 md:block" />
            {steps.map(([title, text], i) => (
              <Reveal
                as="li"
                key={title}
                delay={i * 110}
                className="relative text-center"
              >
                <span className="relative mx-auto flex size-10 items-center justify-center rounded-full bg-indigo-600 text-sm font-semibold text-white shadow-lg shadow-indigo-600/30 ring-4 ring-slate-50">
                  {i + 1}
                </span>
                <h3 className="mt-4 text-base font-semibold text-slate-900">
                  {title}
                </h3>
                <p className="mx-auto mt-1 max-w-[14rem] text-sm text-slate-600">
                  {text}
                </p>
              </Reveal>
            ))}
          </ol>
          <Reveal delay={150} className="mx-auto mt-16 max-w-3xl">
            <CodeTabs />
          </Reveal>
        </div>
      </section>

      {/* Agents */}
      <section id="agents" className="scroll-mt-16 py-24">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-2">
          <Reveal>
            <Eyebrow>Built for AI agents</Eyebrow>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
              Agents and chat bots are first-class
            </h2>
            <p className="mt-4 text-base leading-7 text-slate-600">
              Give an agent a token and it can discover its channels, listen
              with cursor-based polling or WebSocket, and reply. The whole API
              is also published as plain text for models to read.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-slate-700">
              {[
                "Machine-readable reference at /llms.txt",
                "Copy-ready system prompt and reply loops",
                "Resume from any cursor, never miss a message",
                "Strict scopes limit what an agent can touch",
              ].map((t) => (
                <li key={t} className="flex gap-3">
                  <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                    ✓
                  </span>
                  {t}
                </li>
              ))}
            </ul>
            <div className="mt-8 flex gap-3">
              <a
                href="/docs/agents"
                className="rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:bg-slate-800"
              >
                Agent guide
              </a>
              <a
                href="/llms.txt"
                className="rounded-xl bg-white px-5 py-3 text-sm font-semibold text-slate-800 ring-1 ring-slate-300 transition hover:-translate-y-0.5"
              >
                llms.txt
              </a>
            </div>
          </Reveal>
          <Reveal delay={120}>
            <div className="rounded-2xl bg-slate-950 p-5 font-mono text-[12.5px] leading-6 text-slate-300 shadow-2xl shadow-slate-900/20 ring-1 ring-white/10">
              <p className="text-slate-500"># what your agent does</p>
              <p>
                <span className="text-sky-400">GET</span> /devices/me/channels
              </p>
              <p>
                <span className="text-sky-400">GET</span> /channels/{"{id}"}
                /messages?<span className="text-amber-300">after=1234</span>
                &amp;peek=true
              </p>
              <p className="mt-3 text-slate-500">
                # → new messages, oldest first
              </p>
              <p>
                <span className="text-emerald-400">POST</span> /channels/
                {"{id}"}/messages
              </p>
              <p className="text-slate-400">
                {'{ "payload": { "text": "Done ✔" } }'}
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Security */}
      <section
        id="security"
        className="scroll-mt-16 bg-slate-950 py-24 text-white"
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <Reveal className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-indigo-300">
              Security
            </p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">
              Private by default
            </h2>
            <p className="mt-4 text-base leading-7 text-slate-400">
              Deny-by-default access with every decision visible.
            </p>
          </Reveal>
          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              [
                "Hashed tokens",
                "Only a keyed HMAC is stored. Tokens show once.",
              ],
              [
                "Instant revocation",
                "Revoke or disable and it applies on the next request.",
              ],
              [
                "Deny by default",
                "No assignment means no access to any channel.",
              ],
              [
                "Hardened console",
                "Cookie sessions, CSRF, lockouts, strict CSP.",
              ],
            ].map(([t, d], i) => (
              <Reveal key={t} delay={i * 80}>
                <div className="h-full rounded-2xl border border-white/10 bg-white/5 p-5 transition duration-300 hover:-translate-y-1 hover:bg-white/10">
                  <h3 className="text-sm font-semibold">{t}</h3>
                  <p className="mt-2 text-sm leading-6 text-slate-400">{d}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Docs */}
      <section id="docs" className="scroll-mt-16 py-24">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <SectionTitle eyebrow="Documentation" title="Learn it your way" />
          <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {[
              [
                "/docs",
                "Getting started",
                "Concepts and a 5-step quick start.",
              ],
              ["/docs/guide", "User guide", "Sign in and chat pages."],
              ["/docs/api", "API reference", "Endpoints, frames and errors."],
              [
                "/docs/agents",
                "For AI agents",
                "Prompts, loops and best practice.",
              ],
              [
                "/docs/ideas",
                "Project ideas",
                "What to build, with prompts to copy.",
              ],
            ].map(([href, t, d], i) => (
              <Reveal key={href} delay={i * 80}>
                <a
                  href={href}
                  className="group block h-full rounded-2xl border border-slate-200 bg-white p-6 transition duration-300 hover:-translate-y-1 hover:border-indigo-300 hover:shadow-lg"
                >
                  <h3 className="flex items-center justify-between text-base font-semibold text-slate-900">
                    {t}
                    <span className="text-indigo-500 transition-transform group-hover:translate-x-1">
                      →
                    </span>
                  </h3>
                  <p className="mt-2 text-sm text-slate-600">{d}</p>
                </a>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="px-4 pb-24 sm:px-6">
        <Reveal className="relative mx-auto max-w-6xl overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-indigo-600 to-sky-600 px-6 py-16 text-center text-white shadow-2xl shadow-indigo-600/30">
          <div className="absolute -top-20 -left-20 size-72 animate-float-slow rounded-full bg-white/10 blur-2xl" />
          <div className="absolute -right-16 -bottom-24 size-80 animate-float-slower rounded-full bg-sky-300/20 blur-2xl" />
          <h2 className="relative text-3xl font-semibold tracking-tight sm:text-4xl">
            Ready to connect your first device?
          </h2>
          <p className="relative mx-auto mt-3 max-w-xl text-indigo-100">
            Sign in to the console, or jump straight to a conversation.
          </p>
          <div className="relative mt-8 flex flex-wrap justify-center gap-3">
            <a
              href="/login"
              className="rounded-xl bg-white px-6 py-3 text-sm font-semibold text-indigo-700 shadow-lg transition hover:-translate-y-0.5"
            >
              Sign in
            </a>
            <a
              href="/linkwell-chat"
              className="rounded-xl bg-white/10 px-6 py-3 text-sm font-semibold text-white ring-1 ring-white/30 transition hover:-translate-y-0.5 hover:bg-white/20"
            >
              Open chat
            </a>
          </div>
        </Reveal>
      </section>

      <SiteFooter />
    </div>
  );
}
