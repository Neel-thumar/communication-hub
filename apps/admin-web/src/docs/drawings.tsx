import { useState } from "react";
import { BackupHead } from "../site/home/BackupAgent";
import { question, reply } from "./examples";

/** backup-agent at one size everywhere; `relieved` once he has his answer. */
export function Agent({ relieved = false }: { relieved?: boolean }) {
  return (
    <svg
      className="d-agent"
      viewBox="-72 -138 146 138"
      aria-hidden="true"
      focusable="false"
    >
      <BackupHead look={[6, 2]} mood={relieved ? "relieved" : "uneasy"} />
    </svg>
  );
}

/** Step 1: the three things the page keeps talking about. */
export function ThreeThings() {
  return (
    <figure className="d-three">
      <div className="d-three-device">
        <Agent />
        <b>Device</b>
        <span>Your script, as the hub knows it.</span>
      </div>
      <div className="d-three-token">
        <i aria-hidden="true">hubt_…</i>
        <b>Token</b>
        <span>Its pass. It shows it with every request.</span>
      </div>
      <div className="d-three-channel">
        <div aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <b>Channel</b>
        <span>Where the messages are. Only devices you add can use it.</span>
      </div>
    </figure>
  );
}

/** Step 5: what the phone's answer does at the other end. */
export function AnswerBack() {
  const [answered, setAnswered] = useState(false);
  return (
    <figure className="d-back">
      <Agent relieved={answered} />
      <div>
        <p className="d-back-ask">{question}</p>
        {answered ? (
          <p className="d-back-reply">{reply}</p>
        ) : (
          <button type="button" onClick={() => setAnswered(true)}>
            Answer: {reply}
          </button>
        )}
      </div>
      <figcaption role="status">
        {answered
          ? "The question is answered, and nothing was deleted by mistake."
          : "backup-agent waits for this answer. Give it here too."}
      </figcaption>
    </figure>
  );
}
