import {
  startTransition,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
} from "react";
import { Link, useNavigationType, useSearchParams } from "react-router";
import { FlipBook, type Pair, type Side } from "./FlipBook";
import { LateCover, warmUp } from "./gallery-cover";
import {
  choose,
  halves,
  haves,
  inWords,
  ownIdea,
  quilt,
  readWish,
  times,
  writeWish,
  type Wish,
} from "./gallery-plan";
import "./gallery.css";
import { ideas as all, tiers } from "./ideas";
import { Prompt } from "./kit";
import type { Idea } from "./types";

const paper = { bg: "#e6dfd3", ink: "#241c1a", accent: "#8c3b2e" };
const paint = ({ bg, ink, accent }: Idea["colors"]) =>
  ({ "--bg": bg, "--ink": ink, "--accent": accent }) as CSSProperties;

/** Only ideas you can really open; a folder may be half finished. */
const pages = Object.keys(import.meta.glob("./*/Page.tsx"));
const ideas = all.filter((i) => pages.includes(`./${i.id}/Page.tsx`));
/** The ones with a sentence can be cut in half. */
const cut = ideas.filter((i) => halves[i.id]);
const named = (id: string, or: number) =>
  cut.find((i) => i.id === id) ?? cut[or % cut.length];
const first: Pair | null =
  cut.length > 1
    ? { left: named("game-lobby", 0)!, right: named("photo-frame", 1)! }
    : null;

const after = (idea: Idea) => cut[(cut.indexOf(idea) + 1) % cut.length]!;
function other(than: Idea): Idea {
  const rest = cut.filter((i) => i !== than);
  return rest[Math.floor(Math.random() * rest.length)] ?? than;
}

function World({ idea, span }: { idea: Idea; span: number }) {
  return (
    <li className="gy-world" data-span={span} style={paint(idea.colors)}>
      <Link to={`/ideas/${idea.id}`} className="idea-card gy-card">
        <LateCover idea={idea} />
        <span className="gy-plate">
          <strong>{idea.title}</strong> <span>{idea.pitch}</span>{" "}
          <em>{tiers[idea.tier]}</em>
        </span>
      </Link>
    </li>
  );
}

export function Gallery() {
  const arrived = useNavigationType();
  useEffect(() => {
    document.title = "Project ideas · Linkwell";
    // Going back keeps your place; the browser does that itself.
    if (arrived === "PUSH" && !window.location.hash)
      window.scrollTo({ top: 0, behavior: "instant" });
    // "/ideas#yours" from another page: the browser looked before we were here.
    else if (arrived === "PUSH")
      document
        .getElementById(window.location.hash.slice(1))
        ?.scrollIntoView({ behavior: "instant" });
    // Only on arrival, not when the address changes with your wish.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---- The flip book ---- */
  const [book, setBook] = useState({
    now: first,
    was: first,
    from: "right" as Side,
    turns: 0,
  });
  const [own, setOwn] = useState<{ when: string; then: string } | null>(null);
  const { now, was } = book;
  useEffect(() => {
    if (!now) return;
    warmUp(after(now.left).id);
    warmUp(after(now.right).id);
  }, [now]);
  // The old pages stay until the new covers are there.
  // Always from the latest pair, so quick clicks each turn a page.
  const turn = (from: Side, next: (now: Pair) => Pair) =>
    startTransition(() =>
      setBook((b) =>
        b.now ? { now: next(b.now), was: b.now, from, turns: b.turns + 1 } : b,
      ),
    );

  /* ---- What suits you ---- */
  const [params, setParams] = useSearchParams();
  const [wish, setWish] = useState(() => readWish(params));
  const { fit, rest, loose } = choose(ideas, wish);
  const picky = wish.time !== null || wish.have !== null;
  const spans = quilt(fit.length);
  /** The address only remembers it, for the way back from an idea. */
  function want(change: Partial<Wish>) {
    const next = { ...wish, ...change };
    setWish(next);
    setParams(writeWish(next), { replace: true, preventScrollReset: true });
  }

  /* ---- Your own ---- */
  const when = own?.when ?? (now ? halves[now.left.id]!.when : "");
  const then = own?.then ?? (now ? halves[now.right.id]!.then : "");
  const mine = useMemo(() => ownIdea(when, then, paper), [when, then]);

  return (
    <div className="idea gy" style={paint(paper)}>
      <header className="idea-bar">
        <a href="/">Linkwell</a>
        <a href="/docs">Docs</a>
      </header>
      <main>
        <section className="gy-hero" aria-labelledby="gy-title">
          <div className="gy-hello">
            <h1 id="gy-title">Have an idea.</h1>
            <p>
              Or take one of these {inWords(ideas.length)}. Each is a small
              world to play with, and a prompt that lets your AI agent build it.
            </p>
            <a href="#ideas">Show me the ideas</a>
          </div>
          {now && was && (
            <FlipBook
              pair={now}
              before={was}
              from={book.from}
              turn={book.turns}
              onTurn={(side) => {
                setOwn(null);
                turn(side, (p) => ({ ...p, [side]: after(p[side]) }));
              }}
              onShuffle={() => {
                setOwn(null);
                turn("right", (p) => ({
                  left: other(p.left),
                  right: other(p.right),
                }));
              }}
            />
          )}
        </section>

        <section id="ideas" aria-labelledby="gy-wish">
          <div className="gy-wish">
            <h2 id="gy-wish">What have you got?</h2>
            <p>
              I have{" "}
              <select
                aria-label="How much time you have"
                value={wish.time ?? ""}
                onChange={(e) =>
                  want({ time: (e.target.value || null) as Wish["time"] })
                }
              >
                <option value="">all the time in the world</option>
                {Object.entries(times).map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>{" "}
              and{" "}
              <select
                aria-label="What you have at home"
                value={wish.have ?? ""}
                onChange={(e) =>
                  want({ have: (e.target.value || null) as Wish["have"] })
                }
              >
                <option value="">a drawer full of old things</option>
                {Object.entries(haves).map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
              .
            </p>
            <p role="status">
              {!picky
                ? `Then have a look at all ${inWords(ideas.length)}.`
                : loose
                  ? "Nothing fits both. These suit what you have, and need another evening."
                  : fit.length === 1
                    ? "Then it’s this one."
                    : `Then one of these ${inWords(fit.length)}.`}
            </p>
          </div>
          <ul className="gy-quilt">
            {fit.map((idea, i) => (
              <World key={idea.id} idea={idea} span={spans[i]!} />
            ))}
          </ul>
          {rest.length > 0 && (
            <div className="gy-rest">
              <h3>For another day</h3>
              <ul>
                {rest.map((idea) => (
                  <li key={idea.id} style={paint(idea.colors)}>
                    <Link to={`/ideas/${idea.id}`}>
                      <strong>{idea.title}</strong>{" "}
                      <span>{tiers[idea.tier]}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section id="yours" className="gy-yours" aria-labelledby="gy-yours">
          <h2 id="gy-yours">Or have your own</h2>
          <p>
            Something happens here, so something happens there. That’s all
            Linkwell is for, and all an idea needs. Write both halves; your
            agent asks about the rest.
          </p>
          <div className="gy-write">
            <label>
              <span>When</span>
              <textarea
                rows={2}
                maxLength={120}
                value={when}
                onChange={(e) => setOwn({ when: e.target.value, then })}
              />
            </label>
            <label>
              <span>then</span>
              <textarea
                rows={2}
                maxLength={120}
                value={then}
                onChange={(e) => setOwn({ when, then: e.target.value })}
              />
            </label>
          </div>
        </section>
        <Prompt idea={mine} title="Your idea, ready to build" />
      </main>
    </div>
  );
}
