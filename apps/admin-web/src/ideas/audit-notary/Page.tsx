import {
  useEffect,
  useReducer,
  useRef,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import { Prompt, useStill } from "../kit";
import idea from "./idea";
import {
  Box,
  Fringe,
  Moth,
  Needles,
  Patch,
  Pigeon,
  Threads,
  Tin,
  wool,
} from "./scarf-art";
import {
  differing,
  faultOf,
  firstFault,
  play,
  proper,
  ROOM,
  start,
  type Action,
  type Scarf,
} from "./scarf-state";
import "./Scarf.css";

/** In em, so large text gets the hanging scarf, where words have room. */
const roomy = "(min-width: 60em) and (orientation: landscape)";
function useLying(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const media = window.matchMedia?.(roomy);
      media?.addEventListener("change", changed);
      return () => media?.removeEventListener("change", changed);
    },
    () => window.matchMedia?.(roomy).matches ?? true,
  );
}

type Do = (action: Action) => void;

/** The first number in the words, made smaller. */
function smaller(words: string): [label: string, words: string] {
  const one = /took 1\b/.test(words);
  const n = one ? "0" : "1";
  if (!/\d/.test(words)) return ["Write “You took 1.”", "You took 1."];
  // "At night" goes too: it doesn't help your case.
  return [`Make it ${n}`, words.replace(/\d+/, n).replace(/ At night\./, "")];
}
function blame(words: string): [label: string, words: string] {
  const who = /^Otto/.test(words) ? "Agnes" : "Otto";
  const next = /took/.test(words)
    ? words.replace(/^.*?(?= took)/, who)
    : `${who} was here.`;
  return [`Blame ${who}`, next];
}

function Editor({ s, act }: { s: Scarf; act: Do }) {
  const row = s.rows[s.selected]!;
  const now = proper(s, s.selected);
  const off = differing(row.hash, now.hash);
  const [quick, words] =
    row.body === row.was
      ? smaller(row.body)
      : ["Put the old words back", row.was];
  const [accuse, accused] = blame(row.body);
  return (
    <div className="sn-editor">
      <div className="sn-words">
        <label htmlFor="sn-input">The words of no. {row.seq}</label>
        <input
          id="sn-input"
          value={row.body}
          maxLength={48}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => act({ type: "write", text: e.target.value })}
        />
        <div className="sn-chips">
          <button
            type="button"
            onClick={() => act({ type: "write", text: words })}
          >
            {quick}
          </button>
          <button
            type="button"
            onClick={() => act({ type: "write", text: accused })}
          >
            {accuse}
          </button>
          <button type="button" onClick={() => act({ type: "cut" })}>
            Cut out no. {row.seq}
          </button>
        </div>
      </div>
      <div className="sn-compare">
        <figure>
          <Patch hash={row.hash} seq={row.seq} />
          <figcaption>In the scarf</figcaption>
        </figure>
        <figure>
          <Patch hash={now.hash} seq={now.seq} />
          <figcaption>What it should be</figcaption>
        </figure>
        <p>
          {off ? (
            <>
              <b>{off}</b> of 256 stitches differ
            </>
          ) : (
            <>The same, stitch for stitch</>
          )}
        </p>
      </div>
    </div>
  );
}

/** The selected entry as it travels, with the two threads marked. */
function Payload({ s }: { s: Scarf }) {
  const row = s.rows[s.selected]!;
  return (
    <pre tabIndex={0} aria-label="The selected entry as a message">
      {`{\n  "seq": ${row.seq},\n  "prev": "`}
      <mark style={{ "--wool": wool(row.seq + 2) } as CSSProperties}>
        {row.prev.slice(0, 16)}…
      </mark>
      {`",\n  "body": ${JSON.stringify(row.body)},\n  "hash": "`}
      <mark style={{ "--wool": wool(row.seq) } as CSSProperties}>
        {row.hash.slice(0, 16)}…
      </mark>
      {`"\n}`}
    </pre>
  );
}

const threads = [2, 5, 8, 11, 14];

export default function Page() {
  const lying = useLying();
  const area = useRef<HTMLElement>(null);
  const still = useStill(area);
  const [s, act] = useReducer(play, start);

  useEffect(() => {
    if (!s.checking) return;
    // Scrolled away in the middle of a check: he finishes at once.
    const id = setTimeout(() => act({ type: "step" }), still ? 0 : 430);
    return () => clearTimeout(id);
  }, [s, still]);

  const broken = firstFault(s);
  const target = s.rows[broken < 0 ? s.selected : broken]!;
  const editor = <Editor s={s} act={act} />;
  const faults = s.rows.map((_, i) => faultOf(s, i));
  /** The part behind a snapped thread sags, one step for each. */
  const sag = (i: number) =>
    ({
      "--sag": faults.slice(0, i + 1).filter((f) => f === "link").length,
    }) as CSSProperties;
  const moth = (
    <button
      type="button"
      className="sn-moth"
      aria-label="Poke the moth"
      style={{ ...sag(s.moth), "--at": s.moth } as CSSProperties}
      onClick={() => act({ type: "poke" })}
    >
      <Moth mood={s.mood} busy={s.checking} />
    </button>
  );
  const foot = (
    <div className="sn-foot">
      <p role="status">{s.caption}</p>
      <div className="sn-actions">
        <button type="button" onClick={() => act({ type: "knit" })}>
          Knit no. {target.seq} again
        </button>
        <button
          type="button"
          className="sn-check"
          onClick={() => act({ type: "check", now: still })}
        >
          Let the moth check
        </button>
      </div>
    </div>
  );

  return (
    <div className="sn" data-plan={lying ? "lying" : "hanging"}>
      <section ref={area} className="sn-table" aria-labelledby="sn-title">
        <div className="sn-top">
          <div>
            <h1 id="sn-title">The scarf that can’t lie</h1>
            <p>
              A biscuit register, knitted. Each patch is made from its words and
              from the patch before it.
            </p>
          </div>
          <div className="sn-things">
            <button type="button" onClick={() => act({ type: "take" })}>
              <Tin left={s.tin} />
              <b>{s.tin ? "Take a biscuit" : "Buy a new tin"}</b>
              <span>{s.tin} left</span>
            </button>
            <button type="button" onClick={() => act({ type: "swatch" })}>
              <Pigeon
                swatch={s.swatch}
                cross={s.mood === "stern" && broken < 0}
              />
              <b>Give the pigeon a copy</b>
              <span>
                {s.swatch ? `it has no. ${s.swatch.seq}` : "it has nothing"}
              </span>
            </button>
            <button
              type="button"
              aria-pressed={s.box !== null}
              onClick={() => act({ type: "box" })}
            >
              <Box patches={s.box?.length ?? null} />
              <b>A box for old patches</b>
              <span>{s.box ? `${s.box.length} inside` : "no box"}</span>
            </button>
          </div>
        </div>

        <div className="sn-strip">
          {s.falls && (
            <div key={s.fallen} className="sn-falls" aria-hidden="true">
              <Patch hash={s.falls.hash} seq={s.falls.seq} />
            </div>
          )}
          <div
            className="sn-scarf"
            data-shift={s.fallen ? s.fallen % 2 : undefined}
          >
            <Fringe whole={s.rows[0]!.seq === 1} down={!lying} />
            <ol aria-label="The scarf, oldest patch first">
              {s.rows.map((row, i) => {
                const fault = faults[i];
                const open = i === s.selected;
                return (
                  <li
                    key={row.id}
                    data-open={open || undefined}
                    data-off={fault === "words" || undefined}
                    style={sag(i)}
                  >
                    {i > 0 && (
                      <Threads
                        at={threads}
                        down={!lying}
                        snapped={fault === "link"}
                        color="#efe3cc"
                      />
                    )}
                    <button
                      type="button"
                      className="sn-row"
                      aria-pressed={open}
                      onClick={() => act({ type: "select", index: i })}
                    >
                      <Patch key={row.knits} hash={row.hash} seq={row.seq} />
                      <Threads
                        at={[3, 13]}
                        down={lying}
                        snapped={fault === "words"}
                        color={wool(row.seq)}
                      />
                      <span
                        className="sn-tag"
                        style={{ "--wool": wool(row.seq) } as CSSProperties}
                      >
                        <b>No. {row.seq}</b> {row.body || "(nothing)"}
                        {fault && (
                          <em>
                            {fault === "words"
                              ? "not its words"
                              : "not its neighbour"}
                          </em>
                        )}
                      </span>
                    </button>
                    {!lying && i === s.moth && moth}
                    {open && !lying && editor}
                  </li>
                );
              })}
            </ol>
            <div className="sn-end" style={sag(s.rows.length)}>
              <Needles />
            </div>
          </div>
          {lying && moth}
        </div>

        {/* Lying: right under the scarf. Hanging: last, so it can stick. */}
        {lying && foot}
        {lying && <div className="sn-bench">{editor}</div>}
        <p className="sn-small">
          A toy: nothing is sent anywhere. The patches are real SHA-256 hashes,
          one stitch for each of the 256 bits.{" "}
          <button type="button" onClick={() => act({ type: "reset" })}>
            Start over
          </button>
        </p>
        {!lying && foot}
      </section>

      <section className="sn-under" aria-labelledby="sn-under-title">
        <h2 id="sn-under-title">Turn it over: the wrong side</h2>
        <div className="sn-sides">
          <div>
            <h3>One patch is one message</h3>
            <p>
              This is no. {s.rows[s.selected]!.seq} from the scarf above. The
              hash is made from the number, the words and <code>prev</code>. And{" "}
              <code>prev</code> is the hash of the patch before. That is the
              whole trick.
            </p>
            <p>
              Linkwell has no button to edit a message or delete just one. The
              scarf is for the day you don’t want to trust the table either: the
              server, its database, or your own old copy.
            </p>
          </div>
          <Payload s={s} />
        </div>
        <dl className="sn-proof">
          <div>
            <dt>The scarf shows it</dt>
            <dd>a word was changed</dd>
            <dd>a patch is missing in the middle</dd>
            <dd>two patches changed places</dd>
          </div>
          <div>
            <dt>Only the pigeon shows it</dt>
            <dd>everything was knitted again</dd>
            <dd>the end was cut off</dd>
          </div>
          <div>
            <dt>Nothing shows it</dt>
            <dd>it was a lie when it was written</dd>
          </div>
        </dl>
        <h3>So you build three things and find a pigeon</h3>
        <ol className="sn-parts">
          <li>
            <b>A writer</b> that knits each new entry to the last and sends it
            to a json channel.
          </li>
          <li>
            <b>A box</b>, a file on your own disk. The toy table holds {ROOM}{" "}
            patches. A channel keeps the newest 30, or up to 1,000 if you say
            so.
          </li>
          <li>
            <b>A moth</b> that reads the box and the channel and stops at the
            first thread that doesn’t hold.
          </li>
          <li>
            <b>A pigeon</b>: the newest hash, kept where the writer can’t reach
            it. A channel that belongs to a friend is good. Paper is fine too.
          </li>
        </ol>
      </section>
      <Prompt idea={idea} title="The knitting pattern" />
    </div>
  );
}
