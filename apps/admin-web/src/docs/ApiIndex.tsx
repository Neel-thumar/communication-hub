import { useState } from "react";
import { Link } from "react-router";
import { origin } from "./parts";
import { callGroups } from "./reference";
import { pathsOf, whoText, type Call } from "./reference/types";

const wordsOf = (call: Call, group: string) =>
  [
    call.method,
    ...pathsOf(call),
    call.does,
    whoText[call.who].short,
    group,
    ...[...(call.body ?? []), ...(call.query ?? [])].map((f) => f.name),
  ]
    .join(" ")
    .toLowerCase();

/** One line per call. Nothing else: this page is for finding, not reading. */
export function ApiIndex() {
  const [query, setQuery] = useState("");
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = callGroups.map((group) => ({
    group,
    calls: group.calls.filter((call) => {
      const all = wordsOf(call, group.title);
      return terms.every((term) => all.includes(term));
    }),
  }));
  const count = shown.reduce((sum, { calls }) => sum + calls.length, 0);

  return (
    <>
      <h1>All endpoints</h1>
      <p className="d-lead">
        Every address begins with <code>{origin}/api/v1</code>. Send and receive
        JSON. <Link to="/docs/errors">Errors</Link> look the same everywhere.
      </p>
      <div className="d-narrow">
        <label htmlFor="narrow">Narrow this list</label>
        <input
          id="narrow"
          type="search"
          placeholder="messages, POST, invite…"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <p role="status">
          {terms.length > 0 &&
            (count === 0
              ? "Nothing with these words."
              : `${count} ${count === 1 ? "call" : "calls"}`)}
        </p>
      </div>
      {shown.map(({ group, calls }) => (
        <section
          key={group.slug}
          id={group.slug}
          aria-labelledby={`${group.slug}-title`}
          className="d-index"
          hidden={calls.length === 0}
        >
          <h2 id={`${group.slug}-title`}>
            <Link to={`/docs/api/${group.slug}`}>{group.title}</Link>
          </h2>
          <p>{group.about}</p>
          <ul className="d-calls">
            {calls.map((call) => (
              <li key={call.id}>
                <Link to={`/docs/api/${group.slug}#${call.id}`}>
                  <b>{call.method}</b>
                  <code>{pathsOf(call).join("\n")}</code>
                  <span>{call.does}</span>
                  <i>{whoText[call.who].short}</i>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
