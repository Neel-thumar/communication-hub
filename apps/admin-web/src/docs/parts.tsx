import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Link } from "react-router";
import { langs, setLang, useLang, type Lang } from "./lang";

/** The address the reader is on, so examples work as pasted. */
export const origin =
  typeof window === "undefined" ? "https://your-hub" : window.location.origin;

/** Docs addresses change page without a reload; everything else is a link. */
export function A({ to, children }: { to: string; children: ReactNode }) {
  return to.startsWith("/docs") || to.startsWith("#") ? (
    <Link to={to}>{children}</Link>
  ) : (
    <a href={to}>{children}</a>
  );
}

export function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>
        <Link to={`#${id}`}>{title}</Link>
      </h2>
      {children}
    </section>
  );
}

/** Something to know before going on. */
export function Note({ children }: { children: ReactNode }) {
  return <div className="d-note">{children}</div>;
}

export type Point = string | readonly string[];

/** Marks the message text: the one lime thing in the docs. */
export function Marked({
  text,
  message,
  point,
  also,
}: {
  text: string;
  message?: string | undefined;
  /** What to look at or copy: in a dashed frame. */
  point?: Point | undefined;
  /** A second message, such as the reply. */
  also?: string | undefined;
}) {
  const points = typeof point === "string" ? [point] : (point ?? []);
  const marks = [message, also, ...points].filter((m): m is string => !!m);
  const parts: ReactNode[] = [];
  let rest = text;
  while (rest) {
    const next = marks
      .map((mark) => ({ mark, at: rest.indexOf(mark) }))
      .filter((hit) => hit.at >= 0)
      .sort((a, b) => a.at - b.at)[0];
    if (!next) break;
    parts.push(
      rest.slice(0, next.at),
      !points.includes(next.mark) ? (
        <mark key={parts.length}>{next.mark}</mark>
      ) : (
        <strong key={parts.length}>{next.mark}</strong>
      ),
    );
    rest = rest.slice(next.at + next.mark.length);
  }
  return (
    <>
      {parts}
      {rest}
    </>
  );
}

/** A table on wide screens, blocks on phones. */
export function Table({
  head,
  rows,
}: {
  head: readonly string[];
  rows: readonly (readonly ReactNode[])[];
}) {
  return (
    <table className="d-table">
      <thead>
        <tr>
          {head.map((h) => (
            <th key={h} scope="col">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i}>
            {row.map((cell, j) =>
              j === 0 ? (
                <th key={j} scope="row">
                  {cell}
                </th>
              ) : (
                <td key={j}>{cell}</td>
              ),
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function CopyCode({ text }: { text: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy() {
    const next = await Promise.resolve()
      .then(() => navigator.clipboard.writeText(text))
      .then(
        () => "copied" as const,
        () => "failed" as const,
      );
    setState(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 2000);
  }
  return (
    <button type="button" className="d-copy" onClick={() => void copy()}>
      <span aria-live="polite">
        {state === "copied"
          ? "Copied"
          : state === "failed"
            ? "Select it instead"
            : "Copy"}
      </span>
    </button>
  );
}

/** Reachable by keyboard only when there is something to scroll. */
export function Scroller({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLPreElement>(null);
  const [scrolls, setScrolls] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const check = () => setScrolls(el.scrollWidth > el.clientWidth + 1);
    const observer = new ResizeObserver(check);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, []);
  return (
    <pre
      ref={ref}
      {...(scrolls && { tabIndex: 0, role: "group", "aria-label": label })}
    >
      <code>{children}</code>
    </pre>
  );
}

/** Dark: what you send or run. */
export function CodeBlock({
  label,
  text,
  message,
  point,
  wrap,
}: {
  label: string;
  text: string;
  message?: string;
  point?: Point;
  /** Prose, such as instructions for an agent: to be read, not scrolled. */
  wrap?: boolean;
}) {
  return (
    <div className={wrap ? "d-code d-wrap" : "d-code"}>
      <div className="d-code-bar">
        <span>{label}</span>
        <CopyCode text={text} />
      </div>
      <Scroller label={label}>
        <Marked text={text} message={message} point={point} />
      </Scroller>
    </div>
  );
}

/** Light: what comes back. */
export function Answer({
  status,
  label,
  json,
  message,
  point,
  also,
}: {
  status?: string;
  label?: string;
  json: string;
  message?: string;
  point?: Point;
  also?: string;
}) {
  const curl = useLang() === "curl";
  const title =
    label ?? `You should see${curl ? " (curl prints it on one line)" : ""}`;
  return (
    <div className="d-answer">
      <div className="d-code-bar">
        <span>
          {title}
          {status && <b> {status}</b>}
        </span>
      </div>
      <Scroller label={title}>
        <Marked text={json} message={message} point={point} also={also} />
      </Scroller>
    </div>
  );
}

/** The same call in three languages; the choice holds on every page. */
export function Example({
  code,
  label,
  message,
  point,
}: {
  /** Languages without a version have no tab. */
  code: Partial<Record<Lang, string>>;
  /** What the block needs or does; shown above the code. */
  label: string;
  message?: string;
  point?: Point;
}) {
  const chosen = useLang();
  const shown = langs.filter((l) => code[l]);
  const lang = code[chosen] ? chosen : shown[0]!;
  const text = code[lang]!;
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  // Other blocks change height too: keep the pressed tab where it was.
  const held = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (held.current === null || !root.current) return;
    const moved = root.current.getBoundingClientRect().top - held.current;
    held.current = null;
    if (moved) window.scrollBy({ top: moved, behavior: "instant" });
  }, [lang]);

  function choose(next: Lang) {
    held.current = root.current?.getBoundingClientRect().top ?? null;
    setLang(next);
  }
  function onKeyDown(event: KeyboardEvent) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const index = shown.indexOf(lang) + step + shown.length;
    const next = shown[index % shown.length]!;
    choose(next);
    root.current
      ?.querySelector<HTMLElement>(`[data-lang="${next}"]`)
      ?.focus({ preventScroll: true });
  }

  return (
    <div className="d-code" ref={root}>
      <div className="d-code-bar">
        <div role="tablist" aria-label="Language" onKeyDown={onKeyDown}>
          {shown.map((l) => (
            <button
              key={l}
              type="button"
              role="tab"
              id={`${id}-${l}`}
              data-lang={l}
              aria-selected={l === lang}
              aria-controls={`${id}-panel`}
              tabIndex={l === lang ? 0 : -1}
              onClick={() => choose(l)}
            >
              {l}
            </button>
          ))}
        </div>
        <CopyCode text={text} />
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${lang}`}>
        <p className="d-code-label">{label}</p>
        <Scroller label={`${label}, ${lang}`}>
          <Marked text={text} message={message} point={point} />
        </Scroller>
      </div>
    </div>
  );
}
