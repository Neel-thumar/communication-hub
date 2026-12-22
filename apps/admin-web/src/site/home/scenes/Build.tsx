import {
  Fragment,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { Scene } from "../Scene";
import { Drawing } from "./build-drawing";
import "./Build.css";

const origin =
  typeof window === "undefined" ? "https://your-hub" : window.location.origin;

// The question the whole page follows, and the answer to it.
const TEXT = "About to delete 40 old backups. OK?";
const ANSWER = "Keep the newest 5.";

// Works without an account: llms.txt tells the agent how to open a room with
// its user's phone.
const prompt = `Read ${origin}/llms.txt and open a room I can join from my phone. Before you delete anything, ask me there and wait for my answer.`;

const steps = [
  ["Name the device", "The thing that will talk. Here, backup-agent."],
  ["Make a channel", "The place where it talks. Pick chat and give it a name."],
  ["Let them in", "Tick the agent for that channel. Tick your phone too."],
  [
    "Hand over the key",
    "A token that can read and publish. You see it once, so copy it.",
  ],
] as const;

const samples = [
  {
    name: "curl",
    code: `# Ask. The reply has a cursor.
curl -X POST ${origin}/api/v1/channels/$CHANNEL/messages \\
  -H "Authorization: Bearer $TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"payload":{"text":"${TEXT}"}}'

# Look for anything newer. Repeat until there is.
curl "${origin}/api/v1/channels/$CHANNEL/messages?after=$CURSOR&peek=true" \\
  -H "Authorization: Bearer $TOKEN"`,
    prints: `{"messages":[{…,"payload":{"text":"${ANSWER}"},…}],…}`,
  },
  {
    name: "Python",
    code: `import os, time, requests

channel, token = os.environ["CHANNEL"], os.environ["TOKEN"]
url = f"${origin}/api/v1/channels/{channel}/messages"
hub = requests.Session()
hub.headers["Authorization"] = f"Bearer {token}"

asked = hub.post(url, json={"payload": {"text": "${TEXT}"}})
asked.raise_for_status()
newer = {"after": asked.json()["cursor"], "peek": "true"}
while not (found := hub.get(url, params=newer).json()["messages"]):
    time.sleep(5)
print(found[0]["payload"]["text"])`,
    prints: ANSWER,
  },
  {
    name: "Node",
    code: `const { CHANNEL, TOKEN } = process.env;
const url = \`${origin}/api/v1/channels/\${CHANNEL}/messages\`;
const headers = {
  Authorization: \`Bearer \${TOKEN}\`,
  "Content-Type": "application/json",
};
const payload = { text: "${TEXT}" };
const body = JSON.stringify({ payload });

const asked = await fetch(url, { method: "POST", headers, body });
if (!asked.ok) throw new Error(\`HTTP \${asked.status}\`);
const { cursor } = await asked.json();
let found = [];
while (!found.length) {
  await new Promise((wake) => setTimeout(wake, 5000));
  const res = await fetch(url + \`?after=\${cursor}&peek=true\`, { headers });
  found = (await res.json()).messages;
}
console.log(found[0].payload.text);`,
    prints: ANSWER,
  },
] as const;

/** Where each of the four parts ends up in the code. */
const found = [
  <>
    Nobody has to say who is asking. The token belongs to the <b>device</b>.
  </>,
  <>
    The <b>channel</b> ID goes in the URL.{" "}
    <code>/api/v1/devices/me/channels</code> lists yours.
  </>,
  <>
    <b>Access</b> is checked every single time. Take it away and the next
    request fails.
  </>,
  <>
    The <b>token</b> goes in the header. Keep it out of your code.
  </>,
];

type Copied = "idle" | "done" | "failed";

/** Copies text. If the browser won't, selects `el` so the visitor can. */
function useCopy() {
  const [copied, setCopied] = useState<Copied>("idle");
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function copy(text: string, el: HTMLElement | null) {
    let result: Copied = "done";
    try {
      // Missing on plain http, refused by some browsers: both land in catch.
      await navigator.clipboard.writeText(text);
    } catch {
      if (el) window.getSelection()?.selectAllChildren(el);
      result = "failed";
    }
    setCopied(result);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied("idle"), 4000);
  }
  return { copied, copy, reset: () => setCopied("idle") };
}

function CopyButton({
  copied,
  label,
  className,
  onClick,
}: {
  copied: Copied;
  label: string;
  className: string;
  onClick: () => void;
}) {
  return (
    <>
      <button
        type="button"
        className={`build-copy ${className}`}
        onClick={onClick}
      >
        {/* All labels share one cell, so the button never changes size. */}
        <span data-on={copied === "idle" || undefined}>{label}</span>
        <span data-on={copied === "done" || undefined}>Copied</span>
        <span data-on={copied === "failed" || undefined}>Now copy it</span>
      </button>
      <span role="status" className="sr-only">
        {copied === "done" && "Copied"}
        {copied === "failed" &&
          "The browser refused to copy. The text is selected, copy it yourself."}
      </span>
    </>
  );
}

/** The short way: one prompt, on a sheet laid over the drawing. */
function Prompt() {
  const { copied, copy } = useCopy();
  const text = useRef<HTMLParagraphElement | null>(null);
  return (
    <div className="build-sheet">
      <p ref={text} className="build-prompt">
        {prompt}
      </p>
      <div className="build-block">
        <CopyButton
          copied={copied}
          label="Copy the prompt"
          className="build-copy-prompt"
          onClick={() => void copy(prompt, text.current)}
        />
        <p>
          Paste it into an agent that can make web requests. It gives you a link
          for your phone. No account. The room closes after 24 hours unless you
          extend it.
        </p>
        <p className="build-links">
          <a href="/docs/agents">Agent guide</a>
          <a href="/llms.txt">llms.txt</a>
        </p>
      </div>
    </div>
  );
}

/** Code by line: the question in lime, and the part numbers after 2 and 4. */
function Code({ text }: { text: string }) {
  return text.split("\n").map((line, i) => {
    const pieces = line.split(
      /(About to delete 40 old backups\. OK\?|\$?\{?(?:CHANNEL|channel)\}?(?=\/messages)|\$?\{?(?:TOKEN|token)\}?(?=["`]))/,
    );
    return (
      <span key={i} className="build-line">
        {pieces.map((piece, j) => {
          if (piece === TEXT) return <mark key={j}>{piece}</mark>;
          if (j % 2 === 0) return <Fragment key={j}>{piece}</Fragment>;
          return (
            <span key={j} className="build-var">
              {piece}
              <i aria-hidden="true" data-n={/channel/i.test(piece) ? 2 : 4} />
            </span>
          );
        })}
        {"\n"}
      </span>
    );
  });
}

function CodeTabs() {
  const [tab, setTab] = useState(0);
  const { copied, copy, reset } = useCopy();
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const codes = useRef<(HTMLElement | null)[]>([]);
  const id = useId();

  function choose(i: number) {
    setTab(i);
    reset();
  }

  function onKeyDown(event: KeyboardEvent) {
    const last = samples.length - 1;
    const next = {
      ArrowRight: tab === last ? 0 : tab + 1,
      ArrowLeft: tab === 0 ? last : tab - 1,
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    choose(next);
    tabs.current[next]?.focus();
  }

  return (
    <div className="build-sample">
      <div className="build-bar">
        <div
          role="tablist"
          aria-label="Language"
          className="build-tabs"
          onKeyDown={onKeyDown}
        >
          {samples.map(({ name }, i) => (
            <button
              key={name}
              ref={(el) => {
                tabs.current[i] = el;
              }}
              type="button"
              role="tab"
              id={`${id}-tab-${i}`}
              aria-controls={`${id}-panel-${i}`}
              aria-selected={tab === i}
              tabIndex={tab === i ? 0 : -1}
              onClick={() => choose(i)}
            >
              {name}
            </button>
          ))}
        </div>
        <CopyButton
          copied={copied}
          label="Copy code"
          className="build-copy-code"
          onClick={() => void copy(samples[tab]!.code, codes.current[tab]!)}
        />
      </div>
      {/* Panels are stacked in one cell: the tallest one sets the height. */}
      <div className="build-panels">
        {samples.map(({ name, code, prints }, i) => (
          <div
            key={name}
            role="tabpanel"
            id={`${id}-panel-${i}`}
            aria-labelledby={`${id}-tab-${i}`}
            tabIndex={0}
            className="build-panel"
            data-on={tab === i || undefined}
          >
            <pre>
              <code
                ref={(el) => {
                  codes.current[i] = el;
                }}
              >
                <Code text={code} />
              </code>
            </pre>
            <div className="build-prints">
              <p>Once you have answered, you get</p>
              <pre>
                <code>{prints}</code>
              </pre>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Two ways in. Short: a prompt for your agent. Long: a connector whose four
 * parts are the four steps; scrolling joins them, the token locks them, the
 * question goes through. The same numbers then mark the parts in the code.
 */
export function BuildScene() {
  return (
    <Scene
      id="how"
      theme="drafting"
      labelledBy="how-title"
      className="build-scene"
    >
      {/* Old links point to /#agents. */}
      <div id="agents" className="build-agents">
        <h2 id="how-title" className="title">
          Don&rsquo;t read the docs. <span>Give them to your agent.</span>
        </h2>
        <Prompt />
      </div>

      <div className="build-head">
        <h3>Or do it by hand</h3>
        <p className="lead">
          Four parts make one line your code can talk through. This way needs an
          account, and accounts are by invitation.
        </p>
      </div>

      <Drawing message={TEXT} />

      <ol className="build-steps">
        {steps.map(([title, text], i) => (
          <li key={title}>
            <span className="build-n" aria-hidden="true">
              {i + 1}
            </span>
            <h4>{title}</h4>
            <p>{text}</p>
          </li>
        ))}
      </ol>

      <div className="build-send">
        <div className="build-found">
          <h3>Ask, then wait</h3>
          <p>
            Linkwell carries the question. Your code does the waiting, and the
            deleting.
          </p>
          <ol>
            {found.map((text, i) => (
              <li key={i}>
                <span className="build-n" aria-hidden="true">
                  {i + 1}
                </span>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </div>
        <CodeTabs />
      </div>
    </Scene>
  );
}
