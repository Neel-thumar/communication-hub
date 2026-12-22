import { useEffect, useRef } from "react";
import { HeroCopy } from "./scenes/Hero";

/**
 * Makes the page endless: the last scene runs into a copy of the hero, and
 * once that copy fills the screen the scroll position moves to the real hero,
 * which looks the same. Downwards only, so the top stays a real top.
 * With reduced motion the copy is not displayed and the page simply ends.
 */
export function ScrollLoop() {
  const copy = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    // Moving the page under a dragged scrollbar would make it flicker.
    let dragging = false;
    const check = () => {
      const el = copy.current;
      if (!el || dragging || el.offsetHeight === 0) return;
      const past = -el.getBoundingClientRect().top;
      if (past >= 0) window.scrollTo({ top: past, behavior: "instant" });
    };
    const onDown = (event: PointerEvent) => {
      dragging = event.clientX >= document.documentElement.clientWidth;
    };
    const release = (event: PointerEvent | WheelEvent) => {
      if (!dragging || event.buttons !== 0) return;
      dragging = false;
      check();
    };
    // "Go to the end" means the footer, not one more lap.
    const onKey = (event: KeyboardEvent) => {
      const el = copy.current;
      const toEnd =
        event.key === "End" || (event.metaKey && event.key === "ArrowDown");
      if (!toEnd || !el || el.offsetHeight === 0) return;
      if ((event.target as HTMLElement).closest("input, textarea, [role=tab]"))
        return;
      event.preventDefault();
      window.scrollBy({
        top: el.getBoundingClientRect().top - window.innerHeight,
      });
    };
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointermove", release, { passive: true });
    window.addEventListener("wheel", release, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", check);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointermove", release);
      window.removeEventListener("wheel", release);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return <HeroCopy ref={copy} />;
}
