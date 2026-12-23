import type { Coop } from "./coop-state";

const line = {
  fill: "none",
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

/** The parts hang on one cable, in the order in which a command meets them. */
const parts = [
  {
    name: "Your phone",
    text: "You write “close” in the LinkWell app. There is no app to build.",
    art: (
      <>
        <rect x="36" y="8" width="48" height="88" rx="9" fill="#1f1626" />
        <rect x="41" y="16" width="38" height="70" rx="3" fill="#f3e6d0" />
        <path d="M56 26h17v11H56z" fill="#e3bd6a" />
        <path d="M46 44h22v11H46z" fill="#c9a9b8" />
      </>
    ),
  },
  {
    name: "One chat, “coop”",
    text: "The hub holds each message until the Pi has asked for it.",
    art: (
      <>
        <path d="M60 96V64" stroke="#6a4a3c" strokeWidth="9" />
        <path
          d="M22 66V42c0-14 9-20 18-20h42c10 0 18 8 18 20v24z"
          fill="#3f7078"
        />
        <path d="M22 66V42c0-14 9-20 18-20s18 6 18 20v24z" fill="#335b63" />
        <path
          d="M88 44V10h16v12H88"
          fill="#e3bd4a"
          stroke="#e3bd4a"
          strokeWidth="4"
        />
        <path d="M30 48h20" {...line} stroke="#1f1626" strokeWidth="4" />
      </>
    ),
  },
  {
    name: "A Raspberry Pi",
    text: "It fetches the message, looks how old it is, and acts only on words it knows.",
    art: (
      <>
        <rect x="18" y="34" width="84" height="56" rx="7" fill="#5f7f52" />
        <path d="M28 44h26v24H28zM64 44h28v9H64z" fill="#2f2838" />
        <path
          d="M64 62h28M64 70h28M30 80h60"
          {...line}
          stroke="#c9d3a8"
          strokeWidth="3"
          strokeDasharray="1 6"
        />
        <path d="M88 34V8" {...line} stroke="#1f1626" strokeWidth="4" />
      </>
    ),
  },
  {
    name: "A motor and two switches",
    text: "The bottom switch decides what “closed” means. Not the button, not the motor.",
    art: (
      <>
        <path d="M34 96V10M86 96V10" stroke="#f0dfc2" strokeWidth="6" />
        <rect x="38" y="38" width="44" height="46" fill="#d9b98a" />
        <path
          d="M38 46h44M38 76h44M40 74l40-26"
          stroke="#b08650"
          strokeWidth="6"
        />
        <circle cx="60" cy="16" r="11" fill="#8894a0" />
        <path d="M60 16v22" stroke="#1f1626" strokeWidth="3" />
        <path d="M90 20h12M90 88h12" stroke="#d8483f" strokeWidth="8" />
      </>
    ),
  },
  {
    name: "A beam in the doorway",
    text: "It counts, and it stops the door for Brenda. A reader for leg rings adds the names.",
    art: (
      <>
        <path d="M24 96V30M96 96V30" stroke="#f0dfc2" strokeWidth="9" />
        <path
          d="M30 62h60"
          stroke="#e8836a"
          strokeWidth="4"
          strokeDasharray="7 7"
        />
        <rect x="16" y="52" width="16" height="20" rx="3" fill="#1f1626" />
        <rect x="88" y="52" width="16" height="20" rx="3" fill="#1f1626" />
        <circle
          cx="60"
          cy="86"
          r="8"
          fill="none"
          stroke="#e3bd4a"
          strokeWidth="6"
        />
      </>
    ),
  },
] as const;

/** Your newest command and its answer, the way the hub stores them. */
function wire(c: Coop) {
  const asked = c.notes.findLast((n) => n.from === "you");
  const id = (n: number) => `"m${String(n).padStart(3, "0")}"`;
  if (!asked)
    return `POST /channels/{coop}/messages
{ "payload": { "text": "close" } }

201: the hub has it.
Send something in the yard, and you see your own here.`;
  const got = c.notes.find((n) => n.re === asked.id);
  return `POST /channels/{coop}/messages
{ "payload": { "text": ${JSON.stringify(asked.text)} } }

201 { "id": ${id(asked.id)}, "createdAt": "…", … }

${
  got
    ? `And the Pi, when it was done:

{ "payload": { "text": ${JSON.stringify(got.text)} },
  "replyTo": ${id(asked.id)} }`
    : `And the Pi:

(nothing yet)`
}`;
}

export function After({ c }: { c: Coop }) {
  return (
    <section className="gh-after" aria-labelledby="gh-after-title">
      <h2 id="gh-after-title">Behind the red wall</h2>
      <ol className="gh-cable">
        {parts.map(({ name, text, art }) => (
          <li key={name}>
            <svg viewBox="0 0 120 100" aria-hidden="true">
              {art}
            </svg>
            <h3>{name}</h3>
            <p>{text}</p>
          </li>
        ))}
      </ol>
      <div className="gh-wire">
        <div>
          <h3>Sent isn’t done</h3>
          <p>
            201 means: the hub has your command. Whether a door moved, only the
            Pi knows. So it looks at its switches first and answers after that,
            with <code>replyTo</code>, so you see which command it means.
          </p>
          <p>
            The commands and the answers are your own words. Linkwell only
            carries them, and has never met a hen.
          </p>
        </div>
        <pre tabIndex={0} aria-label="Your last command as messages, shortened">
          {wire(c)}
        </pre>
      </div>
    </section>
  );
}
