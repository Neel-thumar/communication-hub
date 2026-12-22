import type { Ref } from "react";
import { BackupHead } from "../BackupAgent";
import { Scene } from "../Scene";
import "./Hero.css";

/**
 * backup-agent holds 40 backups over a bin and texts you first. Scrolling
 * follows its question down the rope, until it lands between the two.
 */
export function HeroScene() {
  return (
    <Scene id="top" theme="paper" labelledBy="top-title" className="hero">
      <div className="hero-inner">
        <HeroFold />
        <div className="hero-lane">
          <div className="hero-stakes">
            <p className="title">Nothing drops until you answer.</p>
            <p className="lead">
              40 backups on one rope, and five of them are from this week. Your
              agent holds on. Linkwell carries its question to your phone, and
              your answer back.
            </p>
          </div>
        </div>
      </div>
    </Scene>
  );
}

/** The first screen. `copy` is the lookalike that closes the loop. */
function HeroFold({ copy = false }: { copy?: boolean }) {
  const Heading = copy ? "div" : "h1";
  return (
    <>
      <div className="hero-fold">
        <Heading id={copy ? undefined : "top-title"} className="display">
          <span>Your scripts,</span> <i className="hero-br" />
          <span>servers</span> <i className="hero-br hero-br-wide" />
          <span>and</span> <i className="hero-br" />
          <span>AI agents</span> <i className="hero-br hero-br-wide" />
          <i className="hero-br" />
          <span>can text you</span>
        </Heading>
        <div className="hero-foot">
          <p className="lead">
            <span>They ask.</span> <span>You answer from your phone.</span>{" "}
            <span>They carry on.</span>
          </p>
          <div className="hero-actions">
            <a href="/agent-connect" className="btn">
              Connect your agent
            </a>
            <a href="/docs" className="btn btn-quiet">
              Read the docs
            </a>
          </div>
        </div>
      </div>
      <Stage />
    </>
  );
}

/**
 * No height of its own: it sits on the line between the first screen and the
 * lane, and everything in it is placed up or down from there.
 */
function Stage() {
  return (
    <div className="hero-stage">
      <p className="hero-name">backup-agent</p>
      <p aria-hidden="true" className="hero-sent">
        Sent. Now I wait.
      </p>
      <Load />
      <div aria-hidden="true" className="hero-bin">
        <span>Delete</span>
      </div>
      <div className="hero-fall">
        <div className="hero-exit">
          <p className="hero-msg">
            <span>About to delete 40</span> <span>old backups. OK?</span>
          </p>
        </div>
      </div>
      <div aria-hidden="true" className="hero-ledge" />
      <Agent />
    </div>
  );
}

const boxes = Array.from({ length: 40 }, (_, i) => i);
const NEW_FROM = 35;

/** The rope and what hangs on it: exactly 40 backups, the newest 5 pale. */
function Load() {
  return (
    <div aria-hidden="true" className="hero-hang">
      <svg viewBox="0 0 360 264" className="hero-load">
        <path
          className="hero-rope"
          d="M180 0 6 38V256M180 0 354 38V256M180 0V38"
        />
        {boxes.map((i) => {
          const x = 6 + (i % 8) * 44;
          const y = 38 + Math.floor(i / 8) * 43;
          return (
            <g key={i} className={i >= NEW_FROM ? "hero-new" : "hero-old"}>
              <rect x={x} y={y} width="40" height="40" rx="5" />
              <path d={`M${x + 9} ${y + 30}h22`} />
              <text x={x + 20} y={y + 21}>
                {i + 1}
              </text>
            </g>
          );
        })}
        <path className="hero-pallet" d="M0 258H360" />
      </svg>
    </div>
  );
}

function Agent() {
  return (
    <svg aria-hidden="true" viewBox="0 0 300 200" className="hero-agent">
      {/* Straight through the hands, so the body can sway along the rope. */}
      <path className="hero-rope" d="M9 185 98 117 150 78" />
      <g className="hero-lean">
        <path className="hero-limb" d="M168 128 118 104" />
        <path className="hero-limb" d="M164 150 118 190M196 158 164 190" />
        <path className="hero-shoe" d="M104 193h18M150 193h18" />
        <g transform="translate(180 168) rotate(15)">
          <BackupHead pupilsClassName="hero-pupils" />
        </g>
        <path className="hero-limb" d="M144 132 96 120" />
      </g>
      <g className="hero-pulley">
        <circle cx="15" cy="198" r="15" />
        <circle cx="15" cy="198" r="4" />
      </g>
    </svg>
  );
}

/**
 * The hero's first screen again, at the very end of the page. ScrollLoop
 * swaps it for the real one; it is a picture, so nothing in it can be used.
 */
export function HeroCopy({ ref }: { ref: Ref<HTMLDivElement> }) {
  return (
    <div
      ref={ref}
      inert
      aria-hidden="true"
      data-theme="paper"
      className="scene hero hero-copy"
    >
      <div className="hero-inner">
        <HeroFold copy />
      </div>
    </div>
  );
}
