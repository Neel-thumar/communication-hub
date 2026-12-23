import { useState } from "react";
import { inJson, question } from "../examples";
import { Marked } from "../parts";
import { PretendHub, statusLine } from "./hub";

const checks = [
  {
    ask: "Does the hub know this token?",
    status: "401",
    text: "Authentication required.",
    broken: "The token is wrong",
  },
  {
    ask: "May this token send?",
    status: "403",
    text: "The credential lacks the required scope.",
    broken: "It may only read",
  },
  {
    ask: "Is this device in the channel?",
    status: "404",
    text: "Channel not found.",
    broken: "The device isn’t in it",
  },
  {
    ask: "Is the message right for a chat?",
    status: "400",
    text: 'A chat message must be exactly {"text": "..."}.',
    broken: "The field has a wrong name",
  },
] as const;

/** One request with the chosen faults, answered by the pretend hub. */
function send(faults: readonly boolean[]) {
  const hub = new PretendHub();
  hub.allowAgent(!faults[1]);
  hub.assignAgent(!faults[2]);
  return hub.request({
    method: "POST",
    path: `/channels/${hub.channel.id}/messages`,
    token: faults[0] ? "hubt_wrong" : hub.agent.token,
    body: { payload: { [faults[3] ? "txt" : "text"]: question } },
  });
}

/** The four checks in their order. All results can be read without pressing. */
export function ChecksDemo() {
  const [faults, setFaults] = useState([false, false, false, false]);
  const answer = send(faults);
  const stopped = faults.indexOf(true);
  const error =
    stopped < 0
      ? null
      : (answer.body as { error: { message: string } }).error.message;

  return (
    <section className="d-toy d-checks" aria-labelledby="checks-title">
      <p id="checks-title" className="d-try-title">
        <b>Break one, or several.</b> A pretend hub: nothing leaves this page.
      </p>
      <ol className="d-checks-list">
        {checks.map((check, i) => (
          <li
            key={check.status}
            data-state={
              stopped < 0 || i < stopped
                ? "passed"
                : i === stopped
                  ? "stopped"
                  : "never"
            }
          >
            <div>
              <b>{check.ask}</b>
              <span>
                {stopped === i
                  ? check.broken
                  : stopped >= 0 && i > stopped
                    ? "The hub doesn’t get this far"
                    : "Yes"}
              </span>
            </div>
            <p>
              If not: <b>{check.status}</b> {check.text}
            </p>
            <button
              type="button"
              className="d-quiet"
              aria-pressed={faults[i]}
              aria-label={`Break check ${i + 1}: ${check.broken}`}
              onClick={() =>
                setFaults(faults.map((fault, j) => (j === i ? !fault : fault)))
              }
            >
              {faults[i] ? "Repair" : "Break"}
            </button>
          </li>
        ))}
      </ol>
      <div className="d-answer d-wrap">
        <pre role="status">
          <code>
            <b>{statusLine(answer.status)}</b>
            {"  "}
            <Marked
              text={
                error
                  ? `"message": "${inJson(error)}"`
                  : `"payload": { "text": "${question}" }`
              }
              message={error ? undefined : question}
              point={error ? inJson(error) : undefined}
            />
          </code>
        </pre>
      </div>
    </section>
  );
}
