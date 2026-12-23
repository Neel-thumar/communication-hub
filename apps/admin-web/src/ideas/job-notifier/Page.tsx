import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { Prompt, useAwake, useReducedMotion } from "../kit";
import { Kitchen } from "./Kitchen";
import idea from "./idea";
import { bake, code, output, pace, start, type Message } from "./oven-state";
import { Street } from "./Street";
import "./oven.css";

const clock = (minute: number) => `21:${String(minute + 10).padStart(2, "0")}`;
const result = (m: Message) =>
  m.end === "done" ? "done, code 0" : `failed, code ${code[m.end]}`;

/** Another tab counts as not looking. Its title tells you when it's done. */
function useTab(baking: boolean, job: string, finish: () => void) {
  const now = useRef({ baking, job, finish });
  useEffect(() => {
    now.current = { baking, job, finish };
  });
  useEffect(() => {
    let own: string | null = null;
    const restore = () => {
      if (own !== null) document.title = own;
      own = null;
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const change = () => {
      clearTimeout(timer);
      restore();
      if (document.visibilityState !== "hidden" || !now.current.baking) return;
      timer = setTimeout(() => {
        now.current.finish();
        own = document.title;
        document.title = `(1) ${now.current.job}: done`;
      }, 4000);
    };
    document.addEventListener("visibilitychange", change);
    return () => {
      clearTimeout(timer);
      restore();
      document.removeEventListener("visibilitychange", change);
    };
  }, []);
}

export default function Page() {
  const room = useRef<HTMLElement>(null);
  const [oven, act] = useReducer(bake, start);
  const reduced = useReducedMotion();
  const awake = useAwake(room, "-25% 0px");
  const [arrived, setArrived] = useState(false);
  const [read, setRead] = useState(0);

  const { place, end, minute, messages, power, open } = oven;
  const baking = end === null;
  const out = place === "street";
  const newest = messages[0];
  const job = oven.job.trim() || "bake loaf";

  // The oven waits for you to arrive, but not for you to stay.
  if (awake && !arrived) setArrived(true);
  if (awake && newest && read !== newest.id) setRead(newest.id);
  useEffect(() => {
    if (!baking || !arrived || reduced) return;
    const looking = awake && !out;
    const id = setTimeout(
      () => act({ type: "tick", looking }),
      looking ? pace.watched : pace.away,
    );
    return () => clearTimeout(id);
  }, [baking, arrived, reduced, awake, out, minute]);
  useTab(baking, job, () => act({ type: "finish" }));

  function leave() {
    act({ type: "leave" });
    if (reduced) act({ type: "finish" });
  }

  const mine = useMemo(
    () =>
      oven.job.trim() === "" || oven.job === start.job
        ? idea
        : {
            ...idea,
            task: `${idea.task}\nThe first command I want to put it in front of: ${oven.job.trim()}`,
          },
    [oven.job],
  );

  return (
    <div className="jn">
      <section
        ref={room}
        id="oven"
        className="jn-room"
        data-place={place}
        aria-labelledby="jn-title"
        onPointerMove={(e) => {
          // The loaf's eyes. Set directly: this fires far too often for React.
          const box = e.currentTarget.getBoundingClientRect();
          const x = (e.clientX - box.left) / box.width - 0.5;
          const y = (e.clientY - box.top) / box.height - 0.6;
          e.currentTarget.style.setProperty("--look-x", `${x * 18}px`);
          e.currentTarget.style.setProperty("--look-y", `${y * 14}px`);
        }}
      >
        <h1 id="jn-title">Nobody watches bread</h1>
        <div className="jn-stage">
          <div className="jn-scene jn-outside">
            <Street
              walked={oven.walked}
              walking={out && baking && !reduced}
              news={!baking}
              power={power}
            />
          </div>
          <div className="jn-scene jn-inside">
            <Kitchen oven={oven} />
          </div>
          {!out && (
            <button
              type="button"
              className="jn-glass"
              aria-label="Knock on the glass"
              onClick={() => act({ type: "knock" })}
            />
          )}
        </div>

        <div className="jn-do">
          <p className="jn-caption" role="status">
            {oven.caption}
          </p>
          <div className="jn-buttons">
            <button
              type="button"
              className="jn-go"
              onClick={() => (out ? act({ type: "home" }) : leave())}
            >
              {out ? "Go home" : "Go out"}
            </button>
            {!out && (
              <>
                <button type="button" onClick={() => act({ type: "stare" })}>
                  Stare
                </button>
                <button type="button" onClick={() => act({ type: "door" })}>
                  {open ? "Shut the door" : "Open the door"}
                </button>
              </>
            )}
            <button type="button" onClick={() => act({ type: "fuse" })}>
              {power ? "Trip the fuse" : "Fuse back in"}
            </button>
            {!baking && (
              <button type="button" onClick={() => act({ type: "again" })}>
                New dough
              </button>
            )}
          </div>
        </div>

        <div className="jn-phone">
          <p className="jn-time">
            <span className="sr-only">Your phone, </span>
            {clock(minute)}
          </p>
          {newest ? (
            <div key={newest.id} className="jn-message">
              <h2>{newest.job}</h2>
              <p>
                {result(newest)}, {newest.minute} min
              </p>
              <ul>
                {output(newest.minute, newest.end)
                  .slice(-5)
                  .map((l) => (
                    <li key={`${l.minute}${l.text}`}>{l.text}</li>
                  ))}
              </ul>
            </div>
          ) : (
            <p className="jn-quiet">
              No news. The bread is in, and you’re {out ? "out" : "looking"}.
            </p>
          )}
          {messages.length > 1 && (
            <ol aria-label="Older messages">
              {messages.slice(1).map((m) => (
                <li key={m.id}>
                  {result(m)}, {m.minute} min
                </li>
              ))}
            </ol>
          )}
        </div>

        <div className="jn-card">
          <label htmlFor="jn-job">What do you sit and watch?</label>
          <input
            id="jn-job"
            value={oven.job}
            maxLength={60}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => act({ type: "job", job: e.target.value })}
          />
          <p>
            From now on:
            <code>
              <b>notify</b> {job}
            </code>
          </p>
        </div>
      </section>

      <section className="jn-truths" aria-labelledby="jn-truths">
        <h2 id="jn-truths">One word in front, then go</h2>
        <div>
          <h3>Good or bad, it writes</h3>
          <p>
            notify runs your command and waits, so you don’t. When it ends,
            crash or no crash, one message goes to your channel: the exit code,
            how long it took, the last five lines.
          </p>
        </div>
        <div>
          <h3>The message waits too</h3>
          <p>
            It sits in the channel until you look, on any phone or laptop you’ve
            let in. The hub keeps the newest messages, 30 unless you choose
            another number.
          </p>
        </div>
        <div>
          <h3>What it can’t do</h3>
          <p>
            If the whole computer goes dark, nobody is left to write. Then
            silence is the message. And it won’t make anything faster. Neither
            did you.
          </p>
        </div>
      </section>
      <Prompt idea={mine} title="Get the recipe" />

      {arrived && !awake && newest && read !== newest.id && (
        <div className="jn-news">
          <a href="#oven" onClick={() => setRead(newest.id)}>
            <b>{newest.job}</b> {result(newest)}. And you weren’t even looking.
          </a>
          <button type="button" onClick={() => setRead(newest.id)}>
            Fine
          </button>
        </div>
      )}
    </div>
  );
}
