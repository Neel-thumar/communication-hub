import {
  useEffect,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { prefersReducedMotion, Scene } from "../Scene";
import { Art } from "./finale-art";
import { replies, start, tell, type Reply } from "./finale-state";
import "./Finale.css";

const origin =
  typeof window === "undefined" ? "https://your-hub" : window.location.origin;
const prompt = `Read ${origin}/llms.txt and open a room I can join from my phone. Before you delete anything, ask me there and wait for my answer.`;

/** How long the question waits before the answer from your phone arrives. */
const PATIENCE = 9000;

/** backup-agent asks one last time, and you answer. */
function Ending() {
  const [story, dispatch] = useReducer(tell, start);
  const stage = useRef<HTMLDivElement | null>(null);
  const landing = useRef<HTMLDivElement | null>(null);
  const buttons = useRef<HTMLDivElement | null>(null);
  const [from, setFrom] = useState({ x: 0, y: 0 });
  const { phase, again } = story;

  function reply(which: Reply, auto = false) {
    // The answer starts where its button is and flies to the conversation.
    const button = buttons.current?.querySelector(`[data-reply="${which}"]`);
    const a = button?.getBoundingClientRect();
    const b = landing.current?.getBoundingClientRect();
    if (a && b && phase !== "sent" && phase !== "falling")
      setFrom({ x: a.left - b.left, y: a.top - b.top });
    dispatch({
      type: "reply",
      reply: which,
      auto,
      now: prefersReducedMotion(),
    });
  }

  useEffect(() => {
    if (phase !== "sent" && phase !== "falling") return;
    const next = () => dispatch({ type: "next" });
    const timer = setTimeout(next, phase === "sent" ? 850 : 2100);
    return () => clearTimeout(timer);
  }, [phase]);

  // Back at the top of the page (the loop leads there): everything hangs again.
  useEffect(() => {
    const top = document.getElementById("top");
    if (phase !== "done" || !top || typeof IntersectionObserver === "undefined")
      return;
    const io = new IntersectionObserver((entries) => {
      if (entries.at(-1)?.isIntersecting) dispatch({ type: "night" });
    });
    io.observe(top);
    return () => io.disconnect();
  }, [phase]);

  // Nobody has to press anything. If you wait, or scroll on, the answer you
  // gave further up arrives by itself. Once: not after starting it again.
  const waiting = phase === "asking" && !again;
  const answer = useRef(reply);
  useEffect(() => {
    answer.current = reply;
  });
  useEffect(() => {
    const load = stage.current?.querySelector(".finale-art");
    const end = stage.current?.lastElementChild;
    if (
      !waiting ||
      !load ||
      !end ||
      typeof IntersectionObserver === "undefined"
    )
      return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arrive = () => answer.current("keep", true);
    const dwell = new IntersectionObserver(
      (entries) => {
        clearTimeout(timer);
        if (entries.at(-1)?.isIntersecting)
          timer = setTimeout(arrive, PATIENCE);
      },
      { threshold: 0.6 },
    );
    // The stage's end is well up the screen (or gone, after a jump); the load
    // is usually still in view.
    const leave = new IntersectionObserver(
      (entries) => {
        const top = entries.at(-1)?.boundingClientRect.top;
        if (top !== undefined && top < window.innerHeight * 0.82) arrive();
      },
      { rootMargin: "0px 0px -18% 0px" },
    );
    dwell.observe(load);
    leave.observe(end);
    return () => {
      clearTimeout(timer);
      dwell.disconnect();
      leave.disconnect();
    };
    // Any reply of yours gives you the full time again.
  }, [waiting, story.n]);

  return (
    <div ref={stage} className="finale-stage">
      <div className="finale-words">
        <h2 id="docs-title" className="display">
          Your turn
        </h2>
        <p className="lead">
          backup-agent has been holding that rope since the top of this page.
          Say something.
        </p>
      </div>
      <div className="finale-chat" data-phase={phase}>
        <p className="msg finale-question">
          About to delete 40 old backups. OK?
        </p>
        <div ref={landing} className="finale-landing">
          {story.answer && (
            <p
              key={story.n}
              className="msg finale-answer"
              style={
                { "--x": `${from.x}px`, "--y": `${from.y}px` } as CSSProperties
              }
            >
              {story.answer}
            </p>
          )}
        </div>
        {story.says && (
          <p
            key={story.says + story.n}
            className="msg finale-says"
            data-done={phase === "done" || undefined}
          >
            {story.says}
          </p>
        )}
      </div>
      <Art phase={phase} again={again} />
      <div className="finale-controls">
        <div
          ref={buttons}
          className="finale-replies"
          role="group"
          aria-label="Answer backup-agent"
        >
          {(Object.keys(replies) as Reply[]).map((which) => (
            <button
              key={which}
              type="button"
              data-reply={which}
              onClick={() => reply(which)}
            >
              {replies[which]}
            </button>
          ))}
        </div>
        <p role="status" className="finale-note">
          {story.says && (
            <span className="sr-only">backup-agent says: {story.says} </span>
          )}
          {story.note}
        </p>
        <button
          type="button"
          className="finale-again"
          onClick={() => dispatch({ type: "again" })}
        >
          Hang them all up again
        </button>
        <span className="finale-true">Only a story. Nothing is deleted.</span>
      </div>
      <i aria-hidden="true" className="finale-end" />
    </div>
  );
}

function CopyPrompt() {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const text = useRef<HTMLParagraphElement | null>(null);
  async function copy() {
    try {
      // Missing on plain http, refused by some browsers: both land in catch.
      await navigator.clipboard.writeText(prompt);
      setState("copied");
    } catch {
      if (text.current) window.getSelection()?.selectAllChildren(text.current);
      setState("failed");
    }
  }
  return (
    <>
      <p ref={text} className="finale-prompt">
        {prompt}
      </p>
      <button type="button" className="btn" onClick={() => void copy()}>
        Copy the prompt
      </button>
      <span role="status" className="finale-copied">
        {state === "copied" && "Copied. Paste it into your agent."}
        {state === "failed" && "It’s selected. Copy it yourself."}
      </span>
    </>
  );
}

/** The five that were kept have something in them. */
const kept = [
  ["36", "/docs", "Overview", "What everything is called"],
  ["37", "/docs/guide", "User guide", "The console and the chat pages"],
  ["38", "/docs/api", "API reference", "Every endpoint and every error"],
  ["39", "/docs/agents", "For AI agents", "Recipes to hand to your agent"],
  ["40", "/docs/ideas", "Project ideas", "Things to build this week"],
] as const;

const links = [
  ["Agent connect", "/agent-connect"],
  ["How it works", "/#how"],
  ["Mobile app", "/#mobile-app"],
  ["Security", "/#security"],
  ["Pull the plug", "/#features"],
  ["Open chat", "/linkwell-chat"],
  ["Chat with a token", "/linkwell-chat/new"],
  ["llms.txt", "/llms.txt"],
  ["Sign in", "/login"],
] as const;

export function FinaleScene() {
  return (
    <Scene
      id="docs"
      theme="paper"
      labelledBy="docs-title"
      stack={false}
      className="finale-scene"
    >
      <Ending />

      <div className="finale-start">
        <div className="finale-start-head">
          <h3 className="title">Now let one of yours ask</h3>
          <p className="lead">
            Linkwell only carried the messages. The asking, the waiting and the
            deleting are your agent’s own work. This tells it to ask first.
          </p>
        </div>
        <div className="finale-first">
          <CopyPrompt />
        </div>
        <ul className="finale-ways">
          <li>
            <a href="/agent-connect">
              <b>Connect two agents</b>
              <span>One link each. No account.</span>
            </a>
          </li>
          <li>
            <a href="/login">
              <b>Sign in</b>
              <span>For your own devices and channels. By invitation.</span>
            </a>
          </li>
        </ul>
      </div>

      <div className="finale-kept">
        <h3 className="title">Five worth keeping</h3>
        <ul>
          {kept.map(([n, href, name, about]) => (
            <li key={n}>
              <a href={href}>
                <i aria-hidden="true">{n}</i>
                <b>{name}</b>
                <span>{about}</span>
                <svg viewBox="8 7 24 20" aria-hidden="true">
                  <path d="M9 14q4-5 8 0M23 14q4-5 8 0M15 20q5 5 10 0" />
                </svg>
              </a>
            </li>
          ))}
        </ul>
      </div>

      <footer className="finale-footer">
        <p>
          <b>Linkwell</b> A private message hub for your devices, scripts and AI
          agents.
        </p>
        <nav aria-label="Footer">
          {links.map(([label, href]) => (
            <a key={href} href={href}>
              {label}
            </a>
          ))}
        </nav>
      </footer>
      <p className="finale-next">The next night, same rope.</p>
    </Scene>
  );
}
