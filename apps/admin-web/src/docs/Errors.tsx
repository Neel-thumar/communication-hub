import {
  errorGroups,
  exampleOf,
  rateLimits,
  sizeLimits,
  slugOf,
  timeLimits,
} from "./errors";
import { A, Answer, Section, Table } from "./parts";

const asks = (fix: string | readonly string[]) =>
  typeof fix !== "string" || fix.includes("?");

/** For looking up. The exact text of the hub is the thing to search for. */
export function Errors() {
  return (
    <>
      <h1>Errors and limits</h1>
      <p className="d-lead">
        Paste the text of your error into Find above, or go to its number. Each
        entry says what it means, and what to do.
      </p>
      <ul className="d-jump" aria-label="Go to a status">
        {errorGroups.map((group) => (
          <li key={group.status}>
            <A to={`#s${group.status}`}>{group.status}</A>
          </li>
        ))}
        <li>
          <A to="#limits">Limits</A>
        </li>
        <li>
          <A to="#rates">How fast</A>
        </li>
      </ul>

      {errorGroups.map((group) => (
        <Section
          key={group.status}
          id={`s${group.status}`}
          title={`${group.status}: ${group.title}`}
        >
          {group.about && <p>{group.about}</p>}
          <dl className="d-causes d-errors">
            {group.entries.map((entry) => (
              <div key={entry.text} id={slugOf(group.status, entry.text)}>
                <dt>{exampleOf(entry.text)}</dt>
                <dd>{entry.why}</dd>
                {entry.fix && (
                  <dd>
                    <b>{asks(entry.fix) ? "Check: " : "Do: "}</b>
                    {typeof entry.fix === "string" ? (
                      entry.fix
                    ) : (
                      <ol>
                        {entry.fix.map((step) => (
                          <li key={step}>{step}</li>
                        ))}
                      </ol>
                    )}
                  </dd>
                )}
              </div>
            ))}
          </dl>
        </Section>
      ))}

      <Section id="shape" title="What an error looks like">
        <Answer
          label="Every error has this form"
          json={`{
  "error": {
    "code": "not_found",
    "message": "Channel not found.",
    "requestId": "req-1k"
  }
}`}
        />
        <p>
          Let your program decide by the HTTP status, not by the text: texts can
          change. If you ask somebody for help, give them the{" "}
          <code>requestId</code>. Closed WebSockets have{" "}
          <A to="/docs/live#problems">their own codes</A>.
        </p>
      </Section>

      <Section id="limits" title="How much, and how long">
        <Table head={["Size", "Limit"]} rows={sizeLimits} />
        <Table head={["Time", "Limit"]} rows={timeLimits} />
        <p>
          An admin can change some of these.{" "}
          <A to="/docs/api/hub#capabilities">Ask the hub</A> for its own
          numbers.
        </p>
      </Section>

      <Section id="rates" title="How fast">
        <Table
          head={["What", "At once", "After that", "Counted"]}
          rows={rateLimits}
        />
        <p>
          Over the limit you get 429 and the header <code>Retry-After</code>{" "}
          with the seconds to wait.
        </p>
      </Section>
    </>
  );
}
