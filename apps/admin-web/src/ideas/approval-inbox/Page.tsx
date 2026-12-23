import { memo } from "react";
import { Prompt } from "../kit";
import { Desk, useDesk } from "./Desk";
import idea from "./idea";
import type { Message } from "./ministry-state";
import "./ministry.css";

const answers: readonly [string, string][] = [
  [
    "What is it?",
    "A small function, ask(). Your agent calls it before anything it can’t take back, and does nothing until it returns.",
  ],
  [
    "Where do the forms go?",
    "Into one json channel. Questions, answers and results are messages you design yourself. Linkwell carries them. It has no approve button of its own.",
  ],
  [
    "Which answer counts?",
    "The first one that carries the number of the question and comes from a device on your list. The hub writes the sender on every message, so a potato can’t sign as you.",
  ],
  [
    "And if nobody answers?",
    "The agent’s own clock runs out and ask() says no. The sand is in your code, not in the hub.",
  ],
  [
    "Where do I stamp?",
    "On a small page on your own server. It keeps the token, you keep the thumb.",
  ],
];

/** The same story as messages: what the real channel would hold. */
const Carbon = memo(function Carbon({ log }: { log: readonly Message[] }) {
  return (
    <div className="mm-carbon">
      <h2>The carbon copy</h2>
      <p>
        Your desk, as messages. This channel keeps the newest 6. A real one
        keeps 30, or as many as you say.
      </p>
      <ol>
        {log.map((m) => (
          <li key={m.key}>
            <b>{m.device}</b>
            <code>{JSON.stringify(m.payload)}</code>
            {m.note && <em>{m.note}</em>}
          </li>
        ))}
      </ol>
    </div>
  );
});

/** Outside the page, so the ticking desk never renders it again. */
const foot = (
  <div className="mm-prompt">
    <Prompt idea={idea} title="Form 1: have it built" />
    <p>Accounts on this hub are by invitation.</p>
  </div>
);
const zero = (
  <div className="mm-zero">
    <h2 id="mm-zero">Form 0: how to open a ministry</h2>
    <dl>
      {answers.map(([q, a]) => (
        <div key={q}>
          <dt>{q}</dt>
          <dd>{a}</dd>
        </div>
      ))}
    </dl>
    <p className="mm-signed" aria-hidden="true">
      The Minister
    </p>
  </div>
);

export default function Page() {
  const [desk, dispatch] = useDesk();
  return (
    <>
      <Desk desk={desk} dispatch={dispatch} />
      <section className="mm-drawer" aria-labelledby="mm-zero">
        {zero}
        <Carbon log={desk.log} />
      </section>
      {foot}
    </>
  );
}
