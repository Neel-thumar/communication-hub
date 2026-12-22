import { memo, useState, type CSSProperties, type MouseEvent } from "react";
import { BackupHead } from "../BackupAgent";
import { Scene, useActiveStep } from "../Scene";
import "./Journey.css";

/** What the backups say, by step: who, and the line. */
const quips: Record<number, { step: number; says: string }> = {
  4: { step: 1, says: "Did it say ‘delete’?" },
  1: { step: 2, says: "Please be refused." },
  3: { step: 3, says: "Is it still up there?" },
  5: { step: 4, says: "It’s coming down." },
  38: { step: 5, says: "But I’m from this week." },
};
const quipAt = (step: number) =>
  Object.entries(quips).find(([, quip]) => quip.step === step);

/** What one says when you poke it. The newest five and sleepers have their own. */
const pokes = [
  "Do I look old to you?",
  "Careful, I’m full of photos.",
  "Say no. Just say no.",
  "Nobody ever opens me.",
  "Take 12. Not me.",
  "I still work, you know.",
  "Is that your finger?",
];
const newPokes = ["I’m from Monday!", "I still smell new.", "Not me. Them."];
const sleepy = (n: number) => n !== 3 && (n * 7) % 10 < 7;

const checks = [
  { ask: "Is its token good?", no: "401" },
  { ask: "May it publish?", no: "403" },
  { ask: "Is this its channel?", no: "404" },
];

/** Older messages above it. Cursors skip: all channels share the numbers. */
const older = [1187, 1191, 1196];

/** The question. One line break, like in the hero. */
const Question = ({ still = false }: { still?: boolean }) => (
  <span className={`msg journey-msg ${still ? "journey-still" : ""}`}>
    About to delete 40
    <br />
    old backups. OK?
  </span>
);

const brows = [
  "",
  "M16 13 40 6M60 6 84 13", // worried
  "",
  "M16 7 40 12M60 6 84 6", // suspicious
  "M16 12 40 6M60 6 84 12",
];
const mouths = [
  "M40 63h20",
  "M38 65q6-7 12 0t12 0",
  "M44 62a6 5 0 1 0 12 0a6 5 0 1 0-12 0",
  "M38 66q12-9 24 0",
  "M40 63h20",
  "M43 64h14",
  "M38 66q12-9 24 0",
];
/** Clenched teeth, like backup-agent's. */
const teeth = "M36 54h28v13h-28ZM45 54v13M55 54v13";

/**
 * The newest five hang on the left of the last row, where the phone in the
 * last step does not cover them.
 */
const numberAt = (place: number) =>
  place < 30 ? place + 1 : place < 35 ? place + 6 : place - 4;

/**
 * One backup from the hero's rope, seen close enough to have a face.
 * --c/--r is its place in the wide load (10 x 4), --cn/--rn in the narrow one
 * (8 x 5); the CSS works out from them where its eyes must point.
 */
const Backup = memo(function Backup({
  place,
  says,
  onSaid,
}: {
  place: number;
  /** Set while it answers a poke. */
  says: string | undefined;
  onSaid: () => void;
}) {
  const n = numberAt(place);
  const quip = quips[n];
  const style = {
    "--c": place % 10,
    "--r": Math.floor(place / 10),
    "--cn": place % 8,
    "--rn": Math.floor(place / 8),
  } as CSSProperties;
  const kind = [
    "journey-backup",
    n > 35 && "journey-new",
    // Number 3 can't sleep; about a third of the others keep it company.
    sleepy(n) && "journey-sleepy",
    says && "journey-poked",
    quip && `journey-speaks journey-speaks-${quip.step}`,
  ];
  return (
    <div className={kind.filter(Boolean).join(" ")} style={style} data-n={n}>
      <svg viewBox="0 0 100 80">
        <g className="journey-awake">
          <path
            className="journey-white"
            d="M14 32a15 15 0 1 0 30 0a15 15 0 1 0-30 0M56 32a15 15 0 1 0 30 0a15 15 0 1 0-30 0"
          />
          <path
            className="journey-pupils"
            d="M22 32a7 7 0 1 0 14 0a7 7 0 1 0-14 0M64 32a7 7 0 1 0 14 0a7 7 0 1 0-14 0"
          />
          <path className="journey-stroke" d={brows[n % brows.length]} />
        </g>
        <path
          className="journey-stroke journey-asleep"
          d="M16 32q13 11 26 0M58 32q13 11 26 0"
        />
        <path
          className="journey-stroke"
          d={n % 9 === 5 ? teeth : mouths[n % mouths.length]}
        />
        <text x="8" y="73">
          {n}
        </text>
      </svg>
      {quip && <span className="journey-quip">{quip.says}</span>}
      {says && (
        <span className="journey-said" onAnimationEnd={onSaid}>
          {says}
        </span>
      )}
    </div>
  );
});

/**
 * The load from the hero: exactly 40 backups on one rope. Poke one and it
 * answers; only a joke, so it is not offered to keyboards or screen readers.
 */
const Load = memo(function Load() {
  const [poked, setPoked] = useState<{ n: number; says: string } | null>(null);
  const [done] = useState(() => () => setPoked(null));
  function poke(event: MouseEvent<HTMLElement>) {
    const box = (event.target as Element).closest<HTMLElement>("[data-n]");
    if (!box) return;
    const n = Number(box.dataset.n);
    const night = box.closest("[data-step]")?.getAttribute("data-step") === "3";
    const lines = n > 35 ? newPokes : pokes;
    setPoked({
      n,
      says:
        night && sleepy(n) ? "Five more minutes." : lines[n % lines.length]!,
    });
  }
  return (
    <div aria-hidden="true" className="journey-load">
      <div className="journey-hang">
        <i className="journey-rope" />
        <svg
          className="journey-sling"
          viewBox="0 0 100 10"
          preserveAspectRatio="none"
        >
          <path d="M0 10 50 0 100 10" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="journey-backups" onClick={poke}>
          {Array.from({ length: 40 }, (_, place) => (
            <Backup
              key={place}
              place={place}
              says={numberAt(place) === poked?.n ? poked.says : undefined}
              onSaid={done}
            />
          ))}
        </div>
      </div>
    </div>
  );
});

function Phone({ still = false }: { still?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={`journey-phone ${still ? "journey-still" : "journey-phone-live"}`}
    >
      <div className="journey-screen">
        <b className="journey-from">
          <svg viewBox="-70 -134 142 136">
            <BackupHead look={[0, 2]} />
          </svg>
          backup-agent
        </b>
        {still && <Question still />}
        <span className="journey-receipt">Read up to 1204</span>
        <span className="journey-input">
          <i className="loop" />
        </span>
        <i className="journey-keys" />
      </div>
    </div>
  );
}

/** The backups' line as text: for screen readers, and shown when not pinned. */
function Quip({ step }: { step: number }) {
  const [who, quip] = quipAt(step) ?? [];
  return (
    <p className="journey-aside">
      Backup {who}: “{quip?.says}”
    </p>
  );
}

/**
 * The 40 backups watch the question about them travel to you. Pinned: one
 * stage, six beats (0 is the heading); the load stays, the question moves over
 * it, night falls while it waits, and at the end everyone looks at the reader.
 * Not pinned (reduced motion, very short screens): the load, then five steps
 * one under the other.
 */
export function JourneyScene() {
  const [step, marker] = useActiveStep(6);
  return (
    <Scene id="journey" theme="sky" labelledBy="journey-title">
      <div className="journey-track">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <i
            key={i}
            ref={marker(i)}
            aria-hidden="true"
            className={`journey-marker journey-marker-${i}`}
          />
        ))}
        <div className="journey-stage" data-step={step}>
          <i className="journey-night" aria-hidden="true" />
          <div className="journey-intro">
            <h2 id="journey-title" className="display">
              40 backups are waiting
            </h2>
            <p className="lead">
              There’s a question about them on its way to you. All they can do
              is watch it go.
            </p>
          </div>
          <Load />
          <Phone />

          <ol className="journey-steps">
            <li className="journey-step journey-step-1">
              <div className="journey-text">
                <h3>It leaves</h3>
                <p>
                  One HTTP request, with the device’s own token attached. No
                  goodbye.
                </p>
                <Quip step={1} />
              </div>
              <div className="journey-art" aria-hidden="true">
                <code className="journey-post">
                  POST /api/v1/channels/&#123;id&#125;/messages
                </code>
                <Question still />
                <code className="journey-pass journey-still">
                  Bearer hubt_…
                </code>
              </div>
            </li>

            <li className="journey-step journey-step-2">
              <div className="journey-text">
                <h3>It gets stopped</h3>
                <p>
                  Good token? Allowed to publish? Assigned to this channel? One
                  no, and the question goes nowhere.
                </p>
                <Quip step={2} />
              </div>
              <div className="journey-art" aria-hidden="true">
                <i className="journey-post-pole" />
                {checks.map((check, i) => (
                  <div
                    key={check.no}
                    className={`journey-check journey-check-${i}`}
                  >
                    <span>
                      {check.ask} <code>or {check.no}</code>
                    </span>
                    <i className="journey-boom" />
                  </div>
                ))}
              </div>
            </li>

            <li className="journey-step journey-step-3">
              <div className="journey-text">
                <h3>It waits up all night</h3>
                <p>
                  You’re asleep. The channel stores the question in order, under
                  its own number, and keeps it with its newest messages: 30 by
                  default, up to 1,000.
                </p>
                <Quip step={3} />
              </div>
              <div className="journey-art" aria-hidden="true">
                {older.map((cursor, i) => (
                  <div
                    key={cursor}
                    className={`journey-older journey-older-${i}`}
                  >
                    <code>{cursor}</code>
                    <i />
                  </div>
                ))}
                <Question still />
                <code className="journey-cursor">cursor 1204</code>
              </div>
            </li>

            <li className="journey-step journey-step-4">
              <div className="journey-text">
                <h3>Your phone wakes up</h3>
                <p>
                  It asks for anything newer than the last number it saw, and
                  down comes the question. Where live delivery is on, it doesn’t
                  even have to ask.
                </p>
                <Quip step={4} />
              </div>
              <div className="journey-art" aria-hidden="true">
                <Question still />
                <span className="journey-ask">
                  Anything after 1196?
                  <code>GET …/messages?after=1196</code>
                  <code>or live, over WebSocket</code>
                </span>
              </div>
            </li>

            <li className="journey-step journey-step-5">
              <div className="journey-text">
                <h3>
                  You’ve read it.
                  <br />
                  Well?
                </h3>
                <p>
                  The sender can see how far you’ve read, not what you’re
                  thinking. backup-agent’s own code waits for your answer, so
                  nothing gets deleted.
                </p>
                <Quip step={5} />
              </div>
              <div className="journey-art" aria-hidden="true">
                <Phone still />
              </div>
            </li>
          </ol>

          <div className="journey-traveller" aria-hidden="true">
            <Question />
            <code className="journey-pass">Bearer hubt_…</code>
          </div>
        </div>
      </div>
    </Scene>
  );
}
