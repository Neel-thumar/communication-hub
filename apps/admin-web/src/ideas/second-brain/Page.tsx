import {
  useEffect,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Link } from "react-router";
import { ideas } from "../ideas";
import { Prompt, useAwake, useCopy, useReducedMotion } from "../kit";
import { drawers, nameOf, type DrawerId } from "./filing";
import idea from "./idea";
import {
  begin,
  busy,
  doubles,
  iso,
  KEEPS,
  markdown,
  pace,
  pile,
  run,
  unread,
  type File,
} from "./library-state";
import { Mole, type Pose } from "./Mole";
import { Bag, Basket, Bell, Hook, Lamp, Portrait, Stool, Tin } from "./Things";
import "./library.css";

/** Where on the wall, for seven columns and for three. */
const place = (i: number) =>
  ({
    "--c7": i % 7,
    "--r7": Math.floor(i / 7),
    "--c3": i % 3,
    "--r3": Math.floor(i / 3),
  }) as CSSProperties;

function Paper({
  file,
  files,
  onTurn,
}: {
  file: File;
  files: readonly File[];
  onTurn: (file: File) => void;
}) {
  const { state, copy } = useCopy();
  const at = files.indexOf(file);
  const from = ideas.find((i) => i.id === file.idea);
  return (
    <div className="sb-paper" data-more={files.length > 1 || undefined}>
      <div className="sb-paper-head">
        <h2>{file.name}</h2>
        <p>
          {nameOf(file.drawer)}, {at + 1} of {files.length}
        </p>
      </div>
      <pre tabIndex={0} aria-label={`The file ${file.name}`}>
        {markdown(file)}
      </pre>
      <div className="sb-paper-foot">
        <button type="button" onClick={() => void copy(markdown(file))}>
          <span aria-live="polite">
            {state === "copied"
              ? "Copied"
              : state === "failed"
                ? "Select it instead"
                : "Copy the file"}
          </span>
        </button>
        {files.length > 1 && (
          <button
            type="button"
            onClick={() => onTurn(files[(at + 1) % files.length]!)}
          >
            Next card
          </button>
        )}
        {from && (
          <p>
            Overheard in <Link to={`/ideas/${from.id}`}>{from.title}</Link>
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * His best day: cards from everywhere, once for every new key. It stays in the
 * page, or scrolling would play it again.
 */
function Shower({ n, away }: { n: number; away: boolean }) {
  if (n === 0) return null;
  return (
    <div className="sb-shower" data-away={away || undefined} aria-hidden="true">
      {Array.from({ length: 22 }, (_, i) => (
        <i
          key={i}
          style={
            {
              left: `${(i * 37) % 88}%`,
              top: `${4 + ((i * 29) % 80)}%`,
              animationDelay: `${(i * 53) % 420}ms`,
              "--turn": `${((i * 97) % 500) - 250}deg`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

export default function Page() {
  const room = useRef<HTMLElement>(null);
  const wall = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const awake = useAwake(room);
  // He waits for you to arrive; after that, whatever you can't see is done at once.
  const [arrived, setArrived] = useState(false);
  if (awake && !arrived) setArrived(true);
  const still = reduced || !awake;
  // When you're at the inbox and the wall is out of sight, he comes down to you.
  const upThere = useAwake(wall, "-40% 0px 0px 0px");
  const down = awake && !upThere;
  const [lib, act] = useReducer(run, null, () => begin(Date.now()));
  const [text, setText] = useState("");
  const [taken, setTaken] = useState(0);
  const [dark, setDark] = useState(false);
  /** A drawer you opened yourself, and the card you see from it. */
  const [open, setOpen] = useState<DrawerId | null>(null);
  const [card, setCard] = useState<string | null>(null);

  const { job, files, bookmark, inbox, lunch, proud, streak } = lib;
  const works = busy(lib);
  useEffect(() => {
    if (!works || !(arrived || reduced)) return;
    if (still) return act({ type: "settle" });
    const id = setTimeout(() => act({ type: "step" }), pace(lib));
    return () => clearTimeout(id);
  }, [lib, works, still, arrived, reduced]);

  const newest = files.at(-1);
  // The card you picked, or else the last one he filed.
  const shown =
    (open && files.find((f) => f.name === card && f.drawer === open)) ||
    (open && files.filter((f) => f.drawer === open).at(-1)) ||
    newest;
  const beside = shown ? files.filter((f) => f.drawer === shown.drawer) : [];
  const waiting = unread(lib).length;
  const extra = doubles(lib);

  const pose: Pose = proud ? "proud" : (job?.phase ?? "waits");
  const last = newest ? drawers.findIndex((d) => d.id === newest.drawer) : 6;
  const target =
    job && job.phase !== "reads"
      ? drawers.findIndex((d) => d.id === job.drawer)
      : last;

  function think(half: string, from?: string) {
    setOpen(null);
    act({
      type: "think",
      text: half,
      at: iso(Date.now()),
      ...(from && { idea: from }),
    });
  }
  function look(drawer: DrawerId) {
    act({ type: "look", drawer });
    setOpen(open === drawer ? null : drawer);
    setCard(null);
  }

  // When he races through doubles, only the result is worth hearing.
  const words = streak > 2 ? "Again! And again! What a day!" : lib.caption;
  const seen =
    bookmark === null ? 0 : inbox.filter((t) => t.cursor <= bookmark).length;
  const scrap = pile[taken % pile.length]!;

  return (
    <div className="sb">
      <section ref={room} className="sb-room" aria-labelledby="sb-title">
        <h1 id="sb-title">The librarian of loose thoughts</h1>

        <div
          ref={wall}
          className="sb-wall"
          style={{ "--pace": `${Math.min(700, pace(lib))}ms` } as CSSProperties}
        >
          <ul className="sb-drawers">
            {drawers.map((d) => {
              const n = files.filter((f) => f.drawer === d.id).length;
              const pulled =
                open === d.id ||
                (job?.phase === "files" && job.drawer === d.id);
              return (
                <li key={d.id}>
                  <button
                    type="button"
                    data-open={pulled || undefined}
                    aria-pressed={open === d.id}
                    onClick={() => look(d.id)}
                  >
                    <span className="sb-cards" data-many={Math.min(n, 6)}>
                      {Array.from({ length: Math.min(n, 6) }, (_, i) => (
                        <i key={i} />
                      ))}
                    </span>
                    <span className="sb-front">
                      <b>{d.name}</b>{" "}
                      <small>
                        {n > 0 && n}
                        <span className="sr-only">
                          {n === 1 ? " file" : n > 1 ? " files" : "empty"}
                        </span>
                      </small>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="sb-nook" aria-hidden="true">
            <Hook out={lunch} />
            {lunch ? <p className="sb-sign">Out to lunch</p> : <Portrait />}
            <Stool />
          </div>
          <div
            className="sb-crew"
            data-away={down || undefined}
            style={place(target)}
            aria-hidden="true"
          >
            <div className="sb-ladder" />
            <div className="sb-climber">{!lunch && <Mole pose={pose} />}</div>
          </div>
          <Shower key={lib.triumphs} n={lib.triumphs} away={down} />
        </div>

        <p className="sb-caption" role="status">
          {words}
        </p>

        <div className="sb-desk" data-dark={dark || undefined}>
          <form
            className="sb-write"
            onSubmit={(e) => {
              e.preventDefault();
              think(text);
              setText("");
            }}
          >
            <label htmlFor="sb-text">Half a thought is enough</label>
            <textarea
              id="sb-text"
              rows={2}
              maxLength={300}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key !== "Enter" ||
                  e.shiftKey ||
                  e.nativeEvent.isComposing
                )
                  return;
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }}
            />
            <button type="submit" className="sb-main">
              Drop it in
            </button>
          </form>

          <div className="sb-pile">
            <i />
            <i />
            <i />
            <button
              key={taken}
              type="button"
              onClick={() => {
                setTaken(taken + 1);
                think(scrap.text, scrap.idea);
              }}
            >
              <small>Take one from the pile</small> <span>{scrap.text}</span>
            </button>
          </div>

          <div className="sb-inbox">
            <div className="sb-inbox-head">
              <h2>The inbox</h2>
              <p>
                {down && !lunch
                  ? words
                  : `Keeps the newest ${KEEPS}. ${waiting === 0 ? "All filed." : `${waiting} to file.`}`}
              </p>
              {down && (
                <div className="sb-visit" aria-hidden="true">
                  {lunch ? (
                    <p className="sb-sign">Out to lunch</p>
                  ) : (
                    <Mole pose={pose} />
                  )}
                  {job?.phase === "files" && !still && <i key={files.length} />}
                </div>
              )}
            </div>
            <div className="sb-spike">
              <ol reversed>
                {[...inbox].reverse().map((t) => (
                  <li
                    key={t.cursor}
                    data-seen={
                      (bookmark !== null && t.cursor <= bookmark) || undefined
                    }
                    data-now={job?.thought.cursor === t.cursor || undefined}
                  >
                    {t.text}
                  </li>
                ))}
              </ol>
              {bookmark !== null && (
                <span
                  className="sb-ribbon"
                  style={{ "--seen": seen } as CSSProperties}
                />
              )}
            </div>
            <button
              type="button"
              className="sb-steal"
              data-gone={bookmark === null || undefined}
              onClick={() => {
                setOpen(null);
                act({ type: "steal" });
              }}
            >
              {bookmark === null ? "No bookmark" : "Steal his bookmark"}
            </button>
            <p className="sb-pocket">
              {lib.pocket === 0
                ? "Your pocket is empty."
                : `In your pocket: ${lib.pocket} ${lib.pocket === 1 ? "bookmark" : "bookmarks"}.`}
            </p>
            <Shower key={lib.triumphs} n={lib.triumphs} away={!down} />
          </div>

          <div className="sb-things">
            <button type="button" onClick={() => act({ type: "lunch" })}>
              {lunch ? <Bell /> : <Tin />}
              {lunch ? "Ring the bell" : "Send him to lunch"}
            </button>
            <button type="button" onClick={() => act({ type: "boo" })}>
              <Bag />
              Boo!
            </button>
            <button type="button" onClick={() => act({ type: "tidy" })}>
              <Basket full={extra > 0} />
              {extra === 0
                ? "No doubles"
                : `Throw out ${extra} ${extra === 1 ? "double" : "doubles"}`}
            </button>
            <button
              type="button"
              className="sb-lamp"
              aria-pressed={!dark}
              onClick={() => {
                setDark(!dark);
                act({ type: "lamp", off: !dark });
              }}
            >
              <Lamp off={dark} />
              <span>Lamp</span>
            </button>
          </div>

          {shown && (
            <Paper
              file={shown}
              files={beside}
              onTurn={(f) => {
                setOpen(f.drawer);
                setCard(f.name);
              }}
            />
          )}
        </div>
      </section>

      <section className="sb-truths" aria-labelledby="sb-truths">
        <h2 id="sb-truths">Yours will be a bit smarter</h2>
        <div>
          <h3>The files are yours</h3>
          <p>
            Plain Markdown in a folder on your own computer. Any notes program
            opens them, and they stay when the inbox forgets.
          </p>
        </div>
        <div>
          <h3>The bookmark is yours too</h3>
          <p>
            Linkwell doesn’t remember where your program was. It keeps a number,
            the cursor, in a small file. Without it, everything still in the
            inbox looks new. You’ve seen what happens then.
          </p>
        </div>
        <div>
          <h3>File first, bookmark second</h3>
          <p>
            Say boo at the wrong moment, and a thought is filed twice, but never
            lost. Yours also looks if a card is already there. The mole feels
            that would be rude.
          </p>
        </div>
      </section>
      <Prompt idea={idea} title="Hire your own mole" />
      <p className="sb-end">
        This was the last idea on the shelf. There’s one empty drawer left, and
        it’s for you. <Link to="/ideas#yours">Put your own idea in it</Link>
      </p>
    </div>
  );
}
