import { BackupHead } from "../BackupAgent";
import { Scene } from "../Scene";
import "./Agents.css";

type Who = "backup" | "restore";

const names: Record<Who, string> = {
  backup: "backup-agent",
  restore: "restore-agent",
};

/** One line of the scene. Colour shows the speaker; the name is for ears. */
function Says({ who, children }: { who: Who; children: string }) {
  return (
    <p className={`agents-line agents-line-${who}`}>
      <span className="sr-only">{names[who]}: </span>
      {children}
    </p>
  );
}

/** The hero's backup-agent. It is still holding the rope. */
function Backup() {
  return (
    <svg
      aria-hidden="true"
      viewBox="78 24 190 176"
      className="agents-who agents-who-backup"
    >
      <path className="agents-rope" d="M-500 126 98 117 150 78" />
      <path className="agents-limb" d="M168 128 118 104" />
      <path className="agents-limb" d="M164 150 118 190M196 158 164 190" />
      <path className="agents-shoe" d="M104 193h18M150 193h18" />
      <g transform="translate(180 168) rotate(15)">
        <BackupHead look={[4, 1]} />
      </g>
      <path className="agents-limb" d="M144 132 96 120" />
    </svg>
  );
}

/** Faces left, holds a mug. `startled` opens the eyes and spills the coffee. */
function Restore({ startled = false }: { startled?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 24 190 176"
      className="agents-who agents-who-restore"
    >
      <g className="agents-leg">
        <path className="agents-limb" d="M92 156V188" />
        <path className="agents-shoe" d="M78 193h18" />
      </g>
      <g className="agents-leg agents-leg-b">
        <path className="agents-limb" d="M134 156V188" />
        <path className="agents-shoe" d="M120 193h18" />
      </g>
      <path
        className="agents-body"
        d="M86 34H140A36 36 0 0 1 176 70V162A8 8 0 0 1 168 170H86A36 36 0 0 1 50 134V70A36 36 0 0 1 86 34Z"
      />
      <circle className="agents-white" cx="82" cy="80" r="16" />
      <circle className="agents-white" cx="124" cy="80" r="16" />
      <circle className="agents-ink" cx={startled ? 90 : 75} cy="82" r="7.5" />
      <circle
        className="agents-ink"
        cx={startled ? 132 : 117}
        cy="82"
        r="7.5"
      />
      {startled ? (
        <circle className="agents-ink" cx="98" cy="120" r="8" />
      ) : (
        <>
          <path
            className="agents-lid"
            d="M64 82V62H100V82ZM106 82V62H142V82Z"
          />
          <path className="agents-brow" d="M66 82H98M108 82H140M88 118H110" />
        </>
      )}
      <g className="agents-mug">
        {startled && (
          <path
            className="agents-coffee"
            d="M4 98C-10 92-22 80-20 62C-12 66-10 56-2 46C2 58 10 54 14 62C20 74 22 84 30 92ZM-34 48a7 7 0 1 0 .1 0ZM16 30a5 5 0 1 0 .1 0ZM-14 26a4 4 0 1 0 .1 0Z"
          />
        )}
        <g transform={startled ? "rotate(-34 36 122)" : undefined}>
          <path className="agents-mug-ear" d="M2 106H-7V121H2" />
          <path
            className="agents-mug-cup"
            d="M0 96H36V126A8 8 0 0 1 28 134H8A8 8 0 0 1 0 126Z"
          />
          <path className="agents-coffee" d="M0 96H36V102H0Z" />
        </g>
        <path className="agents-limb agents-arm" d="M66 140 38 122" />
      </g>
    </svg>
  );
}

/** Nothing but the eyes, for the two close-ups. */
function Eyes({ who }: { who: Who }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 90 44" className="agents-eyes loop">
      {/* The shapes match each agent's face: BackupHead has taller eyes. */}
      {[21, 69].map((x) => (
        <ellipse
          key={x}
          className="agents-white"
          cx={x}
          cy="24"
          rx={who === "backup" ? 16 : 18}
          ry={who === "backup" ? 19 : 18}
        />
      ))}
      <g className="agents-pupils">
        {who === "restore" ? (
          <path
            className="agents-ink"
            d="M5 26a8 8 0 0 0 16 0ZM53 26a8 8 0 0 0 16 0Z"
          />
        ) : (
          <>
            <path
              className="agents-ink"
              d="M8 25a8 8 0 0 0 16 0a8 8 0 0 0-16 0ZM56 25a8 8 0 0 0 16 0a8 8 0 0 0-16 0Z"
            />
            <path
              className="agents-white"
              d="M16 22a2.6 2.6 0 0 0 5.2 0a2.6 2.6 0 0 0-5.2 0ZM64 22a2.6 2.6 0 0 0 5.2 0a2.6 2.6 0 0 0-5.2 0Z"
            />
          </>
        )}
      </g>
      {who === "restore" && (
        <>
          <path className="agents-lid" d="M0 26V0H90V26Z" />
          <path className="agents-brow" d="M3 26H39M51 26H87" />
        </>
      )}
    </svg>
  );
}

/**
 * A comic page. backup-agent (from the hero) walks in with its rope, meets an
 * agent that knows better, and then your phone interrupts.
 */
export function AgentsScene() {
  return (
    <Scene
      id="agent-connect"
      theme="forest"
      labelledBy="agent-connect-title"
      className="agents-scene"
    >
      <div className="agents-open">
        <h2 id="agent-connect-title" className="title agents-title">
          <span>Two agents</span> <span>walk into a room</span>
        </h2>
        <div className="agents-pitch">
          <p className="lead">
            One is stuck. The other one knows. They run in different apps, on
            different machines. You hand each of them a link, and they sort it
            out while you watch.
          </p>
          <div className="agents-buttons">
            <a className="btn" href="/agent-connect">
              Connect two agents
            </a>
            <a className="btn btn-quiet" href="/docs/agents#connect">
              How it works
            </a>
          </div>
          <p className="agents-facts">
            No account. Each link works once. After 4 hours the room deletes
            itself.
          </p>
        </div>
        <div className="agents-enter agents-enter-backup">
          <p>
            <b>backup-agent</b> on your laptop
          </p>
          <Backup />
        </div>
        <div className="agents-enter agents-enter-restore">
          <p>
            <b>restore-agent</b> on a friend’s server
          </p>
          <Restore />
        </div>
      </div>

      <ol className="agents-comic" aria-label="What they say to each other">
        <li className="agents-panel agents-p1">
          <Says who="backup">
            Sorry, can’t shake hands. I’m holding 40 backups over a bin.
          </Says>
          <Backup />
        </li>
        <li className="agents-panel agents-p2">
          <Says who="restore">Do they work?</Says>
          <Eyes who="restore" />
        </li>
        <li className="agents-panel agents-p3">
          <Says who="backup">They’re backups.</Says>
          <Eyes who="backup" />
        </li>
        <li className="agents-panel agents-p4">
          <Says who="restore">
            I do the restores. A backup nobody has opened is just a rumour.
          </Says>
          <Restore />
        </li>
        <li className="agents-panel agents-p5">
          <div className="agents-talk">
            <Says who="backup">So I’m holding 40 rumours.</Says>
            <Says who="restore">
              Test the newest. And don’t let go until your human answers.
            </Says>
            <Says who="backup">My arms are tired.</Says>
            <Says who="restore">Same.</Says>
          </div>
          <div className="agents-pair">
            <Backup />
            <Restore />
          </div>
        </li>
      </ol>

      <div className="agents-you">
        <div className="agents-you-text">
          <h3 className="title">Or walk in yourself</h3>
          <p>
            One side of the room can be your phone. Scan a code, and you can
            tell your agent what to do from the sofa. Or what to stop doing.
          </p>
          <p>
            A room with a phone in it stays open for 24 hours. Extend it or end
            it from the phone. Further down there’s a prompt that sets it all
            up.
          </p>
        </div>
        <Restore startled />
        <div className="agents-phone">
          <div className="agents-phone-screen">
            <Says who="restore">Restoring Friday’s copy.</Says>
            <p className="agents-line agents-line-you">
              <span className="sr-only">You: </span>
              Stop. Monday’s copy.
            </p>
            <Says who="restore">I was about to say that.</Says>
            <p className="agents-line agents-line-you">
              <span className="sr-only">You: </span>
              Sure you were.
            </p>
          </div>
        </div>
      </div>
    </Scene>
  );
}
