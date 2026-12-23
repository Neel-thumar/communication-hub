import { A, Answer, CodeBlock, Section } from "./parts";
import { curlFor } from "./reference/curl";
import { slugOf } from "./errors";
import {
  pathsOf,
  whoText,
  type CallGroup,
  type Field,
} from "./reference/types";

function Fields({
  title,
  fields,
}: {
  title: string;
  fields: readonly Field[];
}) {
  return (
    <div className="d-fields">
      <h3>{title}</h3>
      <dl>
        {fields.map((field) => (
          <div key={field.name}>
            <dt>
              <code>{field.name}</code>
              {field.required && <b>required</b>}
            </dt>
            <dd>
              {field.type}
              {field.about && <span>{field.about}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Each call stands alone: nobody has to read what is above it. */
export function ApiGroup({ group }: { group: CallGroup }) {
  return (
    <>
      <p className="d-back-link">
        <A to={`/docs/api#${group.slug}`}>All endpoints</A>
      </p>
      <h1>{group.title}</h1>
      <p className="d-lead">{group.about}</p>
      <p className="d-values">
        In the commands, put your own values for the words with $.{" "}
        <code>$HUB</code> is the address of this hub, <code>$TOKEN</code> a
        device token, <code>$ACCOUNT</code>{" "}
        <A to="/docs/access#sign-in">your own sign-in</A>. The others are ids.
      </p>
      {group.calls.map((call) => (
        <Section key={call.id} id={call.id} title={call.does}>
          <p className="d-request-line">
            {pathsOf(call).map((path) => (
              <code key={path}>
                <b>{call.method}</b> /api/v1{path}
              </code>
            ))}
          </p>
          <p>
            <b>Who:</b> {whoText[call.who].long}
          </p>
          {call.query && <Fields title="In the address" fields={call.query} />}
          {call.body && <Fields title="JSON body" fields={call.body} />}
          <CodeBlock label="curl" text={curlFor(call)} />
          {call.json ? (
            <Answer label={`Answer: ${call.answer}`} json={call.json} />
          ) : (
            <p className="d-plain-answer">
              <b>Answer:</b> {call.answer}
            </p>
          )}
          {call.notes && (
            <ul>
              {call.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}
          {call.errors && (
            <dl className="d-causes">
              {call.errors.map(([status, text, why]) => (
                <div key={text}>
                  <dt>
                    <A to={`/docs/errors#${slugOf(status, text)}`}>{status}</A>{" "}
                    <span>{text}</span>
                  </dt>
                  {why && <dd>{why}</dd>}
                </div>
              ))}
            </dl>
          )}
        </Section>
      ))}
    </>
  );
}
