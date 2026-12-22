import { useEffect, useRef, useState } from "react";
import { Scene } from "../Scene";
import "./Security.css";

const beats = [
  [
    "Nobody gets in by default.",
    "A new device can’t use a single channel until you assign one.",
  ],
  [
    "You open it for backup-agent.",
    "You assign it one channel, so its question gets through. Every other door stays shut.",
  ],
  [
    "Then its laptop gets stolen.",
    "You disable the device. The very next request gets a 401 and goes no further.",
  ],
] as const;

/** A door in the dark. Light through it means access; scrolling shuts it. */
function Door() {
  return (
    <div className="security-art" aria-hidden="true">
      <div className="security-frame" />
      <div className="security-floor">
        <div className="security-floor-light security-light" />
      </div>
      <div className="security-gap security-light" />
      <div className="security-msg security-msg-in">
        <span className="msg">
          About to delete
          <br />
          40 old backups. OK?
        </span>
      </div>
      <div className="security-msg security-msg-stop">
        <span className="msg">
          Hi, it’s me,
          <br />
          backup-agent.
        </span>
      </div>
    </div>
  );
}

/**
 * A sample token that really shows once: once it is well up the screen it
 * goes, and scrolling back does not return it.
 */
function OnceToken() {
  const box = useRef<HTMLDivElement | null>(null);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setGone(true);
        io.disconnect();
      },
      { rootMargin: "0px 0px -38% 0px", threshold: 0.9 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div
      ref={box}
      className="security-token"
      data-gone={gone || undefined}
      aria-hidden="true"
    >
      <p className="security-token-after">That was it.</p>
      <div className="security-token-strip">
        <p>hubt_7c1e94a0b35d4f62.Rk8sVq2mXw0TnZ4y_example_only</p>
      </div>
    </div>
  );
}

export function SecurityScene() {
  return (
    <Scene
      id="security"
      theme="night"
      labelledBy="security-title"
      className="security-scene"
    >
      <div className="security-track">
        <div className="security-stage">
          <div className="security-words">
            <h2 id="security-title" className="title security-title">
              The door starts shut
            </h2>
            <ol className="security-beats">
              {beats.map(([claim, detail]) => (
                <li key={claim}>
                  <strong>{claim}</strong> <span>{detail}</span>
                </li>
              ))}
            </ol>
          </div>
          <Door />
        </div>
      </div>

      <div className="security-rest">
        <div className="security-once">
          <h3>You see a token once</h3>
          <p>
            The hub doesn’t keep a copy. It keeps a keyed HMAC: enough to
            recognise the token, not enough to repeat it.
          </p>
        </div>
        <OnceToken />
        <div className="security-facts">
          <div>
            <h3>The thief tries your password</h3>
            <p>
              Five wrong guesses lock the account for 15 minutes. The hub
              doesn’t say which part was wrong.
            </p>
          </div>
          <div>
            <h3>The hub writes it down</h3>
            <p>
              Failed sign-ins, and who disabled that laptop. The admin can read
              all of it in the audit trail. Passwords and tokens are never in
              there.
            </p>
          </div>
          <div>
            <h3>Found it behind the sofa?</h3>
            <p>
              Enable the device and its old token works again, until it expires.
            </p>
            <a href="/docs/api#auth" className="btn btn-quiet">
              How tokens work
            </a>
          </div>
        </div>
      </div>
    </Scene>
  );
}
