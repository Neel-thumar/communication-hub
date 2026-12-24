import {
  useEffect,
  useReducer,
  useRef,
  useState,
  type ActionDispatch,
} from "react";
import {
  terminalApp,
  terminalAvailable,
  type TerminalRelease,
} from "../site/terminalApp";
import { DeskScene } from "./desk-scene";
import { desk as start, live, type Act, type Desk } from "./desk-state";
import "./terminal.css";

/** The computer's terminal on the phone: what it is, and a desk to try it on. */
export function TerminalPage({
  release = terminalApp,
}: {
  release?: TerminalRelease;
}) {
  const [desk, act] = useReducer(live, start);
  useEffect(() => {
    document.title = "Terminal · Linkwell";
  }, []);
  // One clock for the build and the heat. It stops when nothing changes.
  const warm = desk.build !== null || desk.heat > 0;
  useEffect(() => {
    if (!warm) return;
    const t = setInterval(() => act({ type: "tick" }), 700);
    return () => clearInterval(t);
  }, [warm]);

  return (
    <main className="tm">
      <nav aria-label="Site" className="tm-bar">
        <a href="/">Linkwell</a>
        <a href="/#mobile-app">The phone app</a>
      </nav>
      <div className="tm-top">
        <header className="tm-head">
          <h1>Your computer stays home. Its terminal comes along.</h1>
          <p>
            A real shell on your own computer, on your phone. Start something,
            put the phone away, and look again later.
          </p>
        </header>
        <div className="tm-home">
          <DeskScene desk={desk} />
        </div>
        <Phone desk={desk} act={act} />
        <Get release={release} />
      </div>
      <About systems={release.systems} />
    </main>
  );
}

function Get({ release }: { release: TerminalRelease }) {
  const [copied, setCopied] = useState(false);
  if (!terminalAvailable(release)) {
    return (
      <section className="tm-get" aria-label="Release">
        <p className="tm-soon">Coming soon</p>
        <p>
          We’re building it now, for {release.systems.join(", ")} first. There’s
          nothing to install yet; this page shows how it is meant to work.
        </p>
      </section>
    );
  }
  const command = release.installCommand!;
  const facts = [
    release.version && `Version ${release.version}`,
    release.sizeMb !== null && `${release.sizeMb} MB`,
    release.systems.join(", "),
    release.minAppVersion &&
      `needs phone app ${release.minAppVersion} or newer`,
  ].filter(Boolean);
  return (
    <section className="tm-get" aria-label="Release">
      <p>Paste this into a terminal on your computer:</p>
      <p className="tm-command">{command}</p>
      <button
        type="button"
        className="tm-btn"
        onClick={() => {
          navigator.clipboard.writeText(command).then(
            () => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            },
            () => window.prompt("Copy this:", command),
          );
        }}
      >
        {copied ? "Copied" : "Copy the line"}
      </button>
      <p>{facts.join(" · ")}</p>
      {release.sha256.map(({ file, sum }) => (
        <p key={file} className="tm-sha">
          SHA-256 of {file}: {sum}
        </p>
      ))}
      {release.sourceUrl && <a href={release.sourceUrl}>Read the source</a>}
    </section>
  );
}

const ready = [
  "ls",
  "cat todo.txt",
  "./build.sh",
  "eject",
  "spd-say dinner",
] as const;

/** The phone: a shell you can type in, or tap. */
function Phone({ desk, act }: { desk: Desk; act: ActionDispatch<[Act]> }) {
  const [text, setText] = useState("");
  const [ctrl, setCtrl] = useState(false);
  const out = useRef<HTMLDivElement>(null);
  const busy = desk.build !== null;

  useEffect(() => {
    const el = out.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [desk.lines, desk.away]);

  const send = (command: string) => {
    act({ type: "run", text: command });
    if (!busy) setText("");
    setCtrl(false);
  };
  const stop = () => {
    act({ type: "stop" });
    setText("");
    setCtrl(false);
  };
  const last = () => setText(desk.history.at(-1) ?? "");

  return (
    <section className="tm-phone" aria-label="Phone, a demo">
      {desk.away ? (
        <div className="tm-locked">
          <p>
            {busy
              ? "The phone is in your pocket. The build doesn’t mind."
              : "The phone is in your pocket. Your shell is still open."}
          </p>
          <button
            type="button"
            className="tm-finger"
            autoFocus
            onClick={() => act({ type: "back" })}
          >
            <svg aria-hidden="true" viewBox="0 0 48 48">
              <path d="M10 32Q8 10 24 10T38 34M17 38Q13 17 24 17T31 40M24 24V40" />
            </svg>
            Unlock and go back
          </button>
        </div>
      ) : (
        <>
          <header>
            <h2>home</h2>
            <button type="button" onClick={() => act({ type: "away" })}>
              Put it away
            </button>
          </header>
          <div
            ref={out}
            className="tm-out"
            role="log"
            aria-label="Terminal"
            tabIndex={0}
          >
            <pre>{desk.lines.join("\n")}</pre>
          </div>
          <div className="tm-ready" role="group" aria-label="Ready commands">
            {ready.map((command) => (
              <button
                key={command}
                type="button"
                disabled={busy}
                onClick={() => send(command)}
              >
                {command}
              </button>
            ))}
          </div>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              send(text);
            }}
          >
            <input
              aria-label="Type a command"
              value={text}
              maxLength={80}
              autoCapitalize="none"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder={busy ? "Ctrl, then C, stops it" : "or type here"}
              onChange={(event) => {
                // Ctrl on the key row, then a letter from the phone keyboard.
                if (ctrl) {
                  setCtrl(false);
                  if (/c$/i.test(event.target.value)) stop();
                } else setText(event.target.value);
              }}
              onKeyDown={(event) => {
                const el = event.currentTarget;
                if (
                  event.ctrlKey &&
                  event.key.toLowerCase() === "c" &&
                  el.selectionStart === el.selectionEnd
                ) {
                  event.preventDefault();
                  stop();
                } else if (event.key === "ArrowUp") {
                  event.preventDefault();
                  last();
                }
              }}
            />
            <button type="submit" disabled={busy}>
              Enter
            </button>
          </form>
          <div className="tm-keys" role="group" aria-label="Keys">
            <button
              type="button"
              aria-pressed={ctrl}
              onClick={() => setCtrl(!ctrl)}
            >
              Ctrl
            </button>
            <button
              type="button"
              onClick={() => (ctrl ? stop() : setText(text + "c"))}
            >
              C
            </button>
            <button type="button" aria-label="Last command" onClick={last}>
              ↑
            </button>
            <button type="button" onClick={() => setText("")}>
              Esc
            </button>
          </div>
        </>
      )}
      <p className="tm-demo">A demo: the desk, the mug and the cat are ours.</p>
    </section>
  );
}

function About({ systems }: { systems: readonly string[] }) {
  return (
    <div className="tm-about">
      <section>
        <h2>One scan connects them</h2>
        <ol className="tm-steps">
          <li>
            <b>Install one small program</b> on the computer, with one line. It
            needs no admin rights, opens no port and starts by itself from then
            on.
          </li>
          <li>
            <b>The computer shows a QR code</b> in its own terminal (
            <code>linkwell pair</code> shows a new one). It never comes from
            this website: that keeps us, and anyone who steals your account, out
            of your shell.
          </li>
          <li>
            <b>Scan it with the app.</b> From then on the two know each other’s
            keys. Open up to eight terminals, side by side as tabs.
          </li>
        </ol>
      </section>

      <section className="tm-wire">
        <h2>The hub carries it, but can’t read it</h2>
        <div className="tm-sees">
          <p>
            <span>You type</span>
            <code>cat diary.txt</code>
          </p>
          <p>
            <span>The hub sees</span>
            <code className="tm-sealed">9c 41 e7 0b f2 58 aa 13</code>
          </p>
          <p>
            <span>Your computer gets</span>
            <code>cat diary.txt</code>
          </p>
        </div>
        <p>
          The phone and the computer encrypt everything between them with SSH.
          The hub passes the bytes on and stores none of them.
        </p>
      </section>

      <section>
        <h2>Who gets in</h2>
        <ul className="tm-list">
          <li>
            <b>Your phone, signed in as you.</b> It takes the same account and a
            phone the computer knows. One of the two opens nothing.
          </li>
          <li>
            <b>And only with you holding it.</b> After five minutes away, the
            app asks for your fingerprint or PIN again.
          </li>
          <li>
            <b>As you, never as root.</b> It’s your normal shell, and sudo asks
            for its password as usual.
          </li>
          <li>
            <b>Never in secret.</b> The computer shows a notification when a
            phone connects. There, <code>linkwell pause</code> shuts everyone
            out and <code>linkwell remove-phone</code> forgets one phone.
          </li>
        </ul>
      </section>

      <section>
        <h2>What it can’t do</h2>
        <ul className="tm-list">
          <li>
            <b>Wake a sleeping computer.</b> Asleep or switched off, it can’t be
            reached.
          </li>
          <li>
            <b>Take over an open window.</b> You get a new shell, not the one
            that is already on your screen.
          </li>
          <li>
            <b>Run on every system.</b> For now it’s {systems.join(", ")}, on
            ordinary PCs (amd64) and on arm64.
          </li>
          <li>
            <b>Feed the cat.</b> It can only call it.
          </li>
        </ul>
      </section>
    </div>
  );
}
