import {
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type ReactNode,
} from "react";

export type SceneTheme =
  | "paper"
  | "forest"
  | "sky"
  | "slate"
  | "coral"
  | "ochre"
  | "drafting"
  | "night"
  | "mist";

export const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

/**
 * One full-width chapter of the home page. It keeps its own colours and, when
 * `stack` is on, holds still while the next scene slides over it.
 * The id sits on the slot (not the sticky scene) so `#links` always land right.
 */
export function Scene({
  id,
  theme,
  labelledBy,
  stack = true,
  className = "",
  children,
}: {
  id: string;
  theme: SceneTheme;
  /** id of the scene's heading. */
  labelledBy: string;
  /** Off for the last scene: nothing covers it. */
  stack?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const slot = useRef<HTMLDivElement | null>(null);
  const scene = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = scene.current;
    if (!el) return;
    // Written straight to the DOM: no React render on resize or scroll.
    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== "undefined") {
      ro = new ResizeObserver(() =>
        el.style.setProperty("--h", `${el.offsetHeight}px`),
      );
      ro.observe(el);
    }
    let near = true;
    const update = () =>
      el.toggleAttribute(
        "data-live",
        near && document.visibilityState === "visible",
      );
    let io: IntersectionObserver | undefined;
    if (typeof IntersectionObserver !== "undefined") {
      near = false;
      io = new IntersectionObserver(
        ([entry]) => {
          near = entry?.isIntersecting ?? true;
          update();
        },
        { rootMargin: "25% 0px" },
      );
      io.observe(el);
    }
    update();
    document.addEventListener("visibilitychange", update);
    return () => {
      ro?.disconnect();
      io?.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  // Tabbing backwards can focus a control that the next scene covers; the
  // browser thinks it is visible, so uncover it here.
  function uncover(event: FocusEvent<HTMLElement>) {
    const next = slot.current?.nextElementSibling;
    if (!next || !event.target.matches(":focus-visible")) return;
    const top = next.getBoundingClientRect().top;
    // Back to where this scene ends and the next has not started to cover it.
    if (event.target.getBoundingClientRect().bottom + 24 > top)
      window.scrollBy({ top: top - window.innerHeight, behavior: "instant" });
  }

  return (
    <div ref={slot} id={id} className="slot" data-stack={stack || undefined}>
      <section
        ref={scene}
        data-theme={theme}
        aria-labelledby={labelledBy}
        onFocus={uncover}
        className={`scene ${className}`}
      >
        {children}
      </section>
    </div>
  );
}

/**
 * Which of `count` tall blocks crosses the middle of the screen. Put `ref(i)`
 * on each block. It reads position, not events, so fast scrolling, jumps and
 * the back button always end on the right step.
 */
export function useActiveStep(count: number) {
  const blocks = useRef<(HTMLElement | null)[]>([]);
  const [active, setActive] = useState(0);
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    // The observer only says "something crossed the middle"; the answer comes
    // from positions, so touching blocks can't leave the wrong one active.
    const io = new IntersectionObserver(
      () => {
        const middle = window.innerHeight / 2;
        const i = blocks.current.findIndex((el) => {
          const box = el?.getBoundingClientRect();
          return box && box.top <= middle && box.bottom > middle;
        });
        if (i >= 0) setActive(i);
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    blocks.current.slice(0, count).forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, [count]);
  const ref = (i: number) => (el: HTMLElement | null) => {
    blocks.current[i] = el;
  };
  return [active, ref] as const;
}
