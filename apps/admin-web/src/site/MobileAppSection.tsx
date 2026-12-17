import { QrCode } from "../components/QrCode";
import { Reveal } from "./motion";
import {
  mobileApp,
  mobileAppAvailable,
  type MobileAppRelease,
} from "./mobileApp";

const Icon = ({ d }: { d: string }) => (
  <svg
    viewBox="0 0 24 24"
    className="size-4"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={d} />
  </svg>
);

const highlights = [
  [
    "End-to-end encrypted",
    "App-to-app chats are locked with keys that pass phone to phone by QR, never through the server.",
    "M6 11V8a6 6 0 1112 0v3M5 11h14v10H5z",
  ],
  [
    "Start or join by QR",
    "Tap + to start a chat or group and show its code; scan someone's code to join.",
    "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2",
  ],
  [
    "Replies, edits, reactions",
    "Answer a message, fix a typo, delete for everyone, or react.",
    "M9 14L4 9l5-5M4 9h11a5 5 0 010 10h-3",
  ],
  [
    "Read ticks",
    "See when the other side has read what you sent.",
    "M3 12l5 5L20 5M9 17l4 4 8-9",
  ],
  [
    "History on your phone",
    "Your messages are kept on the phone, not only on the hub.",
    "M4 7c0-2 3.6-3 8-3s8 1 8 3-3.6 3-8 3-8-1-8-3zm0 0v10c0 2 3.6 3 8 3s8-1 8-3V7M4 12c0 2 3.6 3 8 3s8-1 8-3",
  ],
  [
    "All your devices",
    "Add your tablet or a second phone by scanning a code. No password needed.",
    "M7 3h10v18H7zM11 18h2",
  ],
] as const;

function absolute(url: string): string {
  if (/^https?:\/\//.test(url) || typeof window === "undefined") return url;
  return new URL(url, window.location.origin).toString();
}

function DownloadCard({ release }: { release: MobileAppRelease }) {
  const available = mobileAppAvailable(release);

  if (!available) {
    return (
      <div className="mt-9 rounded-2xl border border-dashed border-indigo-300 bg-white/70 p-5 shadow-sm backdrop-blur sm:p-6">
        <div className="flex flex-wrap items-center gap-4">
          <span
            aria-disabled="true"
            className="inline-flex cursor-not-allowed items-center gap-3 rounded-xl bg-slate-900/90 px-5 py-3 text-white opacity-70"
          >
            <AndroidGlyph />
            <span className="text-left leading-tight">
              <span className="block text-[11px] text-slate-300">
                Android APK
              </span>
              <span className="block text-sm font-semibold">Coming soon</span>
            </span>
          </span>
          <p className="min-w-0 flex-1 text-sm leading-6 text-slate-600">
            The Android app is in testing. Its download will appear right here,
            as a direct APK: no app store needed.
          </p>
        </div>
        <p className="mt-4 border-t border-slate-200 pt-4 text-sm text-slate-600">
          Until then, chat from any browser:{" "}
          <a
            href="/linkwell-chat"
            className="font-semibold text-indigo-600 hover:text-indigo-500"
          >
            open the web chat →
          </a>
        </p>
      </div>
    );
  }

  const url = release.apkUrl!;
  const facts = [
    release.version && `Version ${release.version}`,
    release.sizeMb !== null && `${release.sizeMb} MB`,
    `Android ${release.minAndroid}+`,
    release.releasedOn &&
      `Released ${new Date(release.releasedOn).toLocaleDateString(undefined, { timeZone: "UTC" })}`,
  ].filter(Boolean) as string[];

  return (
    <div className="mt-9 rounded-2xl border border-slate-200 bg-white p-5 shadow-lg shadow-indigo-900/5 sm:p-6">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <a
            href={url}
            download
            className="group inline-flex items-center gap-3 rounded-xl bg-slate-900 px-5 py-3 text-white shadow-lg shadow-slate-900/20 transition hover:-translate-y-0.5 hover:bg-slate-800"
          >
            <AndroidGlyph />
            <span className="text-left leading-tight">
              <span className="block text-[11px] text-slate-300">
                Download for Android
              </span>
              <span className="block text-sm font-semibold">Linkwell APK</span>
            </span>
          </a>
          <p className="mt-3 text-xs text-slate-500">{facts.join(" · ")}</p>
          {release.sha256 && (
            <p className="mt-1 break-all font-mono text-[11px] text-slate-400">
              SHA-256 {release.sha256}
            </p>
          )}
          <details className="mt-4 text-sm text-slate-600">
            <summary className="cursor-pointer font-medium text-slate-800">
              How to install an APK
            </summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>Open the downloaded file on your phone.</li>
              <li>
                If Android asks, allow installs from this source (your browser
                or Files app).
              </li>
              <li>Tap Install, then open Linkwell and sign in.</li>
            </ol>
          </details>
        </div>
        <div className="hidden shrink-0 flex-col items-center gap-2 sm:flex">
          <QrCode value={absolute(url)} label="QR code to download the app" />
          <p className="text-xs text-slate-500">Scan with your phone</p>
        </div>
      </div>
    </div>
  );
}

function AndroidGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-7"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M6 9.2a6 6 0 0112 0z" />
      <path
        d="M8.2 4.4L7 2.6M15.8 4.4L17 2.6"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <circle cx="9.6" cy="6.9" r=".8" fill="#0f172a" />
      <circle cx="14.4" cy="6.9" r=".8" fill="#0f172a" />
      <rect x="6" y="10" width="12" height="8" rx="1.6" />
      <rect x="3" y="10.2" width="2.2" height="6" rx="1.1" />
      <rect x="18.8" y="10.2" width="2.2" height="6" rx="1.1" />
      <rect x="8.6" y="17" width="2.2" height="4.6" rx="1.1" />
      <rect x="13.2" y="17" width="2.2" height="4.6" rx="1.1" />
    </svg>
  );
}

/** A drawn phone showing one encrypted chat; decoration only. */
function PhoneMockup() {
  const bubbles = [
    { me: false, text: "Did the parcel arrive? 📦" },
    { me: true, text: "Yes! Just now, thank you 🙌", ticks: true },
    { me: false, text: "Great. Dinner at 8?", reply: "Yes! Just now…" },
    { me: true, text: "Perfect 👍", ticks: true, reaction: "❤️" },
  ];
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto w-[17rem] sm:w-[18.5rem]"
    >
      <div className="absolute -inset-8 -z-10 rounded-[3rem] bg-gradient-to-br from-indigo-400/30 via-sky-300/30 to-emerald-300/30 blur-2xl" />
      <div className="rounded-[2.6rem] bg-slate-900 p-2.5 shadow-2xl shadow-indigo-900/30 ring-1 ring-slate-700">
        <div className="relative overflow-hidden rounded-[2.1rem] bg-slate-50">
          <div className="absolute top-2 left-1/2 z-10 h-5 w-20 -translate-x-1/2 rounded-full bg-slate-900" />
          {/* App bar */}
          <div className="flex items-center gap-3 bg-indigo-600 px-4 pt-10 pb-3 text-white">
            <span className="flex size-8 items-center justify-center rounded-full bg-white/20 text-sm font-semibold">
              M
            </span>
            <div className="leading-tight">
              <p className="text-sm font-semibold">Maya</p>
              <p className="flex items-center gap-1 text-[10px] text-indigo-100">
                <Icon d="M6 11V8a6 6 0 1112 0v3M5 11h14v10H5z" />
                End-to-end encrypted
              </p>
            </div>
          </div>
          {/* Messages */}
          <div className="space-y-2.5 px-3 py-4">
            {bubbles.map((b, i) => (
              <div
                key={i}
                className={`flex ${b.me ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`relative max-w-[80%] rounded-2xl px-3 py-2 text-[12.5px] leading-5 shadow-sm ${
                    b.me
                      ? "rounded-br-md bg-indigo-600 text-white"
                      : "rounded-bl-md bg-white text-slate-800 ring-1 ring-slate-200"
                  }`}
                >
                  {b.reply && (
                    <p className="mb-1 rounded-md border-l-2 border-indigo-400 bg-indigo-50 px-2 py-0.5 text-[10.5px] text-slate-500">
                      {b.reply}
                    </p>
                  )}
                  {b.text}
                  {b.ticks && (
                    <span className="ml-1.5 text-[10px] text-sky-200">✓✓</span>
                  )}
                  {b.reaction && (
                    <span className="absolute -bottom-2.5 left-2 rounded-full bg-white px-1 text-[11px] shadow ring-1 ring-slate-200">
                      {b.reaction}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
          {/* Composer */}
          <div className="flex items-center gap-2 border-t border-slate-200 bg-white px-3 py-2.5">
            <span className="flex-1 rounded-full bg-slate-100 px-3 py-1.5 text-[11px] text-slate-400">
              Message
            </span>
            <span className="flex size-7 items-center justify-center rounded-full bg-indigo-600 text-white">
              <Icon d="M5 12h14M13 6l6 6-6 6" />
            </span>
          </div>
        </div>
      </div>
      {/* Floating QR chip */}
      <div className="absolute top-24 -left-10 hidden rotate-[-6deg] rounded-xl bg-white p-2 shadow-xl ring-1 ring-slate-200 sm:block">
        <div className="grid size-12 grid-cols-4 gap-0.5">
          {[1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 1, 1, 1, 0, 1].map((on, i) => (
            <span
              key={i}
              className={on ? "rounded-[2px] bg-slate-900" : "bg-transparent"}
            />
          ))}
        </div>
        <p className="mt-1 text-center text-[9px] font-semibold text-slate-600">
          Scan to join
        </p>
      </div>
    </div>
  );
}

/** Home page section for the Android app: a ready slot for the APK download. */
export function MobileAppSection({
  release = mobileApp,
}: {
  release?: MobileAppRelease;
}) {
  const available = mobileAppAvailable(release);
  return (
    <section
      id="mobile-app"
      aria-labelledby="mobile-app-title"
      className="relative isolate scroll-mt-16 overflow-hidden bg-gradient-to-b from-white via-indigo-50/60 to-white py-24"
    >
      <div className="mx-auto grid max-w-6xl items-center gap-14 px-4 sm:px-6 lg:grid-cols-[1.15fr_1fr]">
        <Reveal>
          <span
            className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ring-1 ${
              available
                ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                : "bg-amber-50 text-amber-800 ring-amber-200"
            }`}
          >
            <span
              className={`size-1.5 rounded-full ${available ? "bg-emerald-500" : "bg-amber-500"}`}
            />
            {available
              ? `Android app${release.version ? ` · v${release.version}` : ""}`
              : "Android app · coming soon"}
          </span>
          <h2
            id="mobile-app-title"
            className="mt-4 text-3xl font-semibold tracking-tight text-slate-900 sm:text-5xl sm:leading-[1.1]"
          >
            Linkwell{" "}
            <span className="bg-gradient-to-r from-indigo-600 to-sky-500 bg-clip-text text-transparent">
              in your pocket
            </span>
          </h2>
          <p className="mt-5 max-w-xl text-lg leading-8 text-slate-600">
            Your chats on your phone. Start a chat by showing a QR code, scan a
            friend&apos;s to join, and bring your other devices along the same
            way.
          </p>
          <ul className="mt-8 grid gap-4 sm:grid-cols-2">
            {highlights.map(([title, text, d]) => (
              <li key={title} className="flex gap-3">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600/10 text-indigo-600">
                  <Icon d={d} />
                </span>
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {title}
                  </p>
                  <p className="text-sm leading-6 text-slate-600">{text}</p>
                </div>
              </li>
            ))}
          </ul>
          <DownloadCard release={release} />
        </Reveal>
        <Reveal delay={150}>
          <PhoneMockup />
        </Reveal>
      </div>
    </section>
  );
}
