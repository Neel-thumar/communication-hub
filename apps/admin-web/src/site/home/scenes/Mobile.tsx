/* MobileScene scene. Every class starts with .mobile- */
import type { CSSProperties } from "react";
import { QrCode } from "../../../components/QrCode";
import {
  mobileApp,
  mobileAppAvailable,
  type MobileAppRelease,
} from "../../mobileApp";
import { BackupHead } from "../BackupAgent";
import { Scene } from "../Scene";
import { World } from "./mobile-world";
import "./Mobile.css";

/* Your answer, one word per place. The numbers say when a letter is typed, in
   hundredths of a screen of scrolling; Mobile.css has the turns between. */
const typed: [string, number[]][] = [
  ["Keep", [5, 8, 11, 14]],
  ["the", [28, 31, 34]],
  ["newest", [46, 49, 52, 55, 58, 61]],
  ["5.", [73, 77]],
];
const at = (value: number) => ({ "--at": value }) as CSSProperties;

function absolute(url: string): string {
  if (/^https?:\/\//.test(url) || typeof window === "undefined") return url;
  return new URL(url, window.location.origin).toString();
}

const AndroidGlyph = () => (
  <svg viewBox="0 0 24 14" className="mobile-android" aria-hidden="true">
    <path d="M2 13a10 10 0 0120 0zM6.6 5L4.6 1.6M17.4 5l2-3.4" />
    <circle cx="8" cy="9.2" r="1.1" />
    <circle cx="16" cy="9.2" r="1.1" />
  </svg>
);

/** The button and its facts: always on the first screen, also on a phone. */
function Download({ release }: { release: MobileAppRelease }) {
  if (!mobileAppAvailable(release)) {
    return (
      <div className="mobile-get">
        <p className="btn mobile-btn mobile-btn-off">
          <AndroidGlyph />
          <span>Coming soon</span>
        </p>
        <p className="mobile-facts">
          The Android app is in testing. Until then,{" "}
          <a href="/linkwell-chat" className="mobile-link">
            open the web chat
          </a>
        </p>
      </div>
    );
  }
  const facts = [
    release.version && `Version ${release.version}`,
    release.sizeMb !== null && `${release.sizeMb} MB`,
    `Android ${release.minAndroid}+`,
    release.releasedOn &&
      `Released ${new Date(release.releasedOn).toLocaleDateString(undefined, { timeZone: "UTC" })}`,
  ].filter(Boolean);
  return (
    <div className="mobile-get">
      <a href={release.apkUrl!} download className="btn mobile-btn">
        <AndroidGlyph />
        Download for Android
      </a>
      <p className="mobile-facts">{facts.join(" · ")}</p>
    </div>
  );
}

function Scan({ release }: { release: MobileAppRelease }) {
  const available = mobileAppAvailable(release);
  return (
    <div className="mobile-scan">
      <QrCode
        value={absolute(available ? release.apkUrl! : "/linkwell-chat")}
        label={
          available
            ? "QR code to download the app"
            : "QR code to open the web chat"
        }
      />
      <div>
        <p>
          {available
            ? "Scan with your phone to get the app"
            : "Scan to open the web chat on your phone"}
        </p>
        <p className="mobile-status">
          {available
            ? `Android app${release.version ? ` · v${release.version}` : ""}`
            : "Android app · coming soon"}
        </p>
      </div>
    </div>
  );
}

/** Your phone and your thumbs. They hold still while the world turns. */
function Phone() {
  return (
    <div className="mobile-phone">
      <div className="mobile-bar">
        {/* The answer calms it down. */}
        <svg viewBox="-70 -138 142 140" aria-hidden="true">
          <g className="mobile-uneasy">
            <BackupHead look={[2, 5]} />
          </g>
          <g className="mobile-relieved">
            <BackupHead mood="relieved" />
          </g>
        </svg>
        <p>
          <b>backup-agent</b>
          <small>still holding 40 backups</small>
        </p>
      </div>
      <p className="mobile-question">
        <span className="msg">
          About to delete 40 <br />
          old backups. OK?
        </span>
      </p>
      <div className="mobile-field" aria-hidden="true">
        <span className="mobile-hint">Message</span>
        <span className="mobile-typed">
          {typed.map(([word, times]) => (
            <span key={word}>
              {times.map((time, i) => (
                <i key={time} style={at(time)}>
                  {word[i]}
                </i>
              ))}{" "}
            </span>
          ))}
        </span>
        <svg viewBox="0 0 40 40">
          <circle cx="20" cy="20" r="20" />
          <path d="M20 29V12M13 18.5 20 11.5 27 18.5" />
        </svg>
      </div>
      <svg viewBox="0 0 360 170" className="mobile-keys" aria-hidden="true">
        {[10, 9, 7, 3].map((count, row) =>
          Array.from({ length: count }, (_, i) => {
            const wide = row === 3 && i === 1;
            const width = wide ? 190 : row === 3 ? 62 : 28;
            const x =
              row === 3
                ? [15, 85, 283][i]!
                : 180 - (count * 33 - 5) / 2 + i * 33;
            return (
              <rect
                key={`${row}-${i}`}
                x={x}
                y={row * 41}
                width={width}
                height="34"
                rx="6"
              />
            );
          }),
        )}
      </svg>
      <div className="mobile-thumbs" aria-hidden="true">
        {["left", "right"].map((side) => (
          <svg
            key={side}
            viewBox="0 0 200 480"
            className={`mobile-thumb mobile-thumb-${side}`}
          >
            <path
              className="mobile-skin"
              d="M18 480C-22 300 2 172 56 96L98 34C114 10 146 8 160 28 172 46 164 66 152 84 132 116 122 150 120 188 118 270 132 380 160 480Z"
            />
            <path
              className="mobile-nail"
              d="M122 46C130 30 148 26 154 36 160 48 150 64 138 74 128 72 118 62 122 46Z"
            />
          </svg>
        ))}
      </div>
      <p className="mobile-answer">
        <span className="mobile-reply">Keep the newest 5.</span>
      </p>
    </div>
  );
}

/** A chat code with a key in it: a drawing that no camera can read. */
const KeyCode = () => (
  <svg viewBox="0 0 21 21" className="mobile-code">
    <path d="M0 0h7v7H0zM14 0h7v7h-7zM0 14h7v7H0zM9 0h1v2H9zM11 1h2v1h-2zM9 4h2v1H9zM12 4h1v2h-1zM0 9h2v1H0zM3 11h1v2H3zM0 12h1v1H0zM19 9h2v1h-2zM18 12h2v1h-2zM9 16h1v2H9zM11 15h2v1h-2zM12 18h2v2h-2zM9 20h2v1H9zM15 15h2v2h-2zM18 14h1v2h-1zM20 16h1v3h-1zM16 19h2v2h-2z" />
    <path
      className="mobile-code-hole"
      d="M1 1h5v5H1zM15 1h5v5h-5zM1 15h5v5H1z"
    />
    <path d="M2 2h3v3H2zM16 2h3v3h-3zM2 16h3v3H2z" />
    <path
      className="mobile-code-key"
      d="M7.5 8a2.5 2.5 0 012.45 2H16v3h-1.6v-1.2h-1.2V13h-1.4v-1.2H9.8A2.5 2.5 0 117.5 8zm0 1.6a.9.9 0 100 1.8.9.9 0 000-1.8z"
    />
  </svg>
);

/**
 * You look down at your phone and see your feet. Scrolling turns the world
 * under them, one place per word, until the answer is typed and sent.
 */
export function MobileScene({
  release = mobileApp,
}: {
  release?: MobileAppRelease;
}) {
  const available = mobileAppAvailable(release);
  return (
    <Scene
      id="mobile-app"
      theme="coral"
      labelledBy="mobile-app-title"
      className="mobile-scene"
    >
      <div className="mobile-track">
        <div className="mobile-stage">
          <div className="mobile-head">
            <h2 id="mobile-app-title" className="title mobile-title">
              <span>Answer</span> <span>from</span>{" "}
              <span className="mobile-places">
                <span className="mobile-anywhere">anywhere</span>
                {["the bath", "the bus", "the queue", "bed"].map((place, i) => (
                  <span
                    key={place}
                    aria-hidden="true"
                    className={`mobile-place mobile-place-${i + 1}`}
                  >
                    {place}
                  </span>
                ))}
              </span>
            </h2>
            <p className="lead mobile-lead">
              backup-agent needs four words from you. It doesn&apos;t mind where
              your feet are.
            </p>
            <Download release={release} />
            <Scan release={release} />
          </div>
          <div className="mobile-view">
            <World />
            <Phone />
          </div>
        </div>
      </div>

      <div className="mobile-rest">
        <div className="mobile-tale">
          <div className="mobile-pass" aria-hidden="true">
            <i />
            <KeyCode />
            <i />
          </div>
          <h3>Talking to a person? That chat is locked.</h3>
          <p>
            Chats between phones are end-to-end encrypted. One phone shows a QR
            code, the other scans it. The key is in that code, so the hub never
            gets it.
          </p>
          <p className="mobile-small">
            In chats with your scripts and agents, encryption is a switch.{" "}
            <a href="/docs/api#encryption" className="mobile-link">
              How to turn it on
            </a>
          </p>
        </div>
        <div className="mobile-tale">
          <div className="mobile-file" aria-hidden="true">
            <svg viewBox="0 0 120 90" className="mobile-photo">
              <path className="mobile-photo-sky" d="M0 0h120v90H0z" />
              <path
                className="mobile-photo-sea"
                d="M0 52q10-8 20 0t20 0 20 0 20 0 20 0 20 0v38H0z"
              />
              <path
                className="mobile-photo-feet"
                d="M38 90V48a9 9 0 0118 0v42M64 90V48a9 9 0 0118 0v42"
              />
            </svg>
            <p>
              <b>my-feet.jpg</b>
              Everyone has it. Deleted.
            </p>
          </div>
          <h3>Files know when to leave</h3>
          <p>
            The app encrypts each photo, voice note and document before it goes.
            Once everyone in the chat has it, the hub deletes its copy.
          </p>
          <p className="mobile-small">
            Somebody never picks it up? It goes after 14 days anyway, unless the
            hub is set differently.
          </p>
        </div>
        <div className="mobile-tale">
          <div className="mobile-ring" aria-hidden="true">
            <svg viewBox="0 0 150 100">
              <path d="M22 24q-14 26 0 52M34 34q-8 16 0 32M128 24q14 26 0 52M116 34q8 16 0 32" />
              <rect x="50" y="4" width="50" height="92" rx="10" />
              <circle className="mobile-ring-no" cx="64" cy="76" r="7" />
              <circle className="mobile-ring-yes" cx="86" cy="76" r="7" />
              <text x="75" y="36" textAnchor="middle">
                Mum
              </text>
            </svg>
          </div>
          <h3>It rings, even with the app closed</h3>
          <p>
            Voice and video calls go straight from phone to phone. The hub only
            helps the two find each other.
          </p>
          <p className="mobile-small">
            Some networks don&apos;t let two phones connect directly. Then the
            app says so, and you can still write.
          </p>
        </div>
        <div className="mobile-tale">
          <div className="mobile-note" aria-hidden="true">
            <p>
              <b>LinkWell</b>
              New message
            </p>
          </div>
          <h3>Google knows it came. Not what it says.</h3>
          <p>
            A closed app is woken through Google. That push carries no text and
            no names, only which chat to look in.
          </p>
          <p className="mobile-small">
            The note on your screen gives nothing away either. Too many? Mute
            that chat.
          </p>
        </div>
        <div className="mobile-tale">
          <div className="mobile-name" aria-hidden="true">
            <span>Continue with Google</span>
            <i>Password</i>
          </div>
          <h3>One password less to forget</h3>
          <p>
            Continue with Google, pick a username, and you&apos;re in. The hub
            doesn&apos;t keep your email address.
          </p>
        </div>
        {available && (
          <div className="mobile-install">
            <div className="mobile-apk">
              <AndroidGlyph />
            </div>
            <h3>How to install it</h3>
            <ol>
              <li>Open the downloaded file on your phone.</li>
              <li>
                If Android asks, allow installs from this source (your browser
                or Files app).
              </li>
              <li>Tap Install, then open Linkwell and sign in.</li>
            </ol>
            {release.sha256 && (
              <p className="mobile-sha">
                For careful people: SHA-256 {release.sha256}
              </p>
            )}
          </div>
        )}
      </div>
    </Scene>
  );
}
