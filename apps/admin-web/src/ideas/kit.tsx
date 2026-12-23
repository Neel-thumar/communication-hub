import { useEffect, useRef, useState, type RefObject } from "react";
import { buildPrompt } from "./ideas";
import type { Idea } from "./types";

/**
 * Follows a media query, for layouts that css alone can't switch. Write widths
 * in em, so that very large text gets the narrow layout too.
 */
export function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(
    () => window.matchMedia?.(query).matches ?? false,
  );
  useEffect(() => {
    const media = window.matchMedia?.(query);
    if (!media) return;
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [query]);
  return matches;
}

/** Follows the setting while the page is open. */
export const useReducedMotion = () =>
  useMedia("(prefers-reduced-motion: reduce)");

/**
 * True only while the element is on screen and the tab is visible. Run timers
 * and endless animations only then.
 */
export function useAwake(ref: RefObject<Element | null>, margin = "-10% 0px") {
  const [awake, setAwake] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    let near = false;
    const update = () =>
      setAwake(near && document.visibilityState === "visible");
    const io = new IntersectionObserver(
      ([entry]) => {
        near = entry?.isIntersecting ?? false;
        update();
      },
      { rootMargin: margin },
    );
    io.observe(el);
    document.addEventListener("visibilitychange", update);
    return () => {
      io.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, [ref, margin]);
  return awake;
}

/**
 * True when nothing may move by itself: reduced motion, or off screen. Show
 * results at once then. Watch the whole part of the page people act on, not
 * just the drawing: on phones the buttons can be far below it.
 */
export function useStill(ref: RefObject<Element | null>) {
  const reduced = useReducedMotion();
  const awake = useAwake(ref);
  return reduced || !awake;
}

/** Copies text; `state` is "copied" or "failed" for two seconds. */
export function useCopy() {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  async function copy(text: string) {
    let next: "copied" | "failed" = "copied";
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      next = "failed";
    }
    setState(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 2000);
  }
  return { state, copy };
}

/**
 * The prompt people take away. Every idea page has exactly one. It takes its
 * look from --bg/--ink/--accent and the `idea-prompt*` classes, which a page
 * may restyle.
 */
export function Prompt({
  idea,
  title = "Hand this to your agent",
}: {
  idea: Idea;
  title?: string;
}) {
  const [encrypt, setEncrypt] = useState(false);
  const { state, copy } = useCopy();
  const text = buildPrompt(idea, encrypt);
  return (
    <section className="idea-prompt" aria-labelledby="idea-prompt-title">
      <div className="idea-prompt-head">
        <h2 id="idea-prompt-title">{title}</h2>
        {idea.encrypt && (
          <button
            type="button"
            role="switch"
            aria-checked={encrypt}
            className="idea-prompt-switch"
            onClick={() => setEncrypt(!encrypt)}
          >
            <i aria-hidden="true" />
            Add end-to-end encryption
          </button>
        )}
      </div>
      {/* Focusable, because it scrolls. */}
      <pre className="idea-prompt-text" tabIndex={0} aria-label="The prompt">
        {text}
      </pre>
      <div className="idea-prompt-foot">
        <button
          type="button"
          className="idea-prompt-copy"
          onClick={() => void copy(text)}
        >
          <span aria-live="polite">
            {state === "copied"
              ? "Copied"
              : state === "failed"
                ? "Couldn’t copy. Select the text instead"
                : "Copy the prompt"}
          </span>
        </button>
        <p>
          It needs a device token in <code>HUB_TOKEN</code>.{" "}
          <a href="/docs/guide">How to get one</a>
        </p>
      </div>
    </section>
  );
}
