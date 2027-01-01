import { useEffect, useRef, useState } from "react";

const nav = [
  ["Agent connect", "/#agent-connect"],
  ["How it works", "/#how"],
  ["Mobile app", "/#mobile-app"],
  ["Calls", "/#call"],
  ["Terminal", "/terminal"],
  ["Security", "/#security"],
  ["Docs", "/docs"],
] as const;

/** How far to scroll back up (px) before the bar returns. */
const SHOW_AFTER = 160;

/**
 * A solid pill in the ink colour of the scene below it, so it always reads. Home only.
 */
export function HomeHeader() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      root.current?.querySelector("button")?.focus();
    };
    const onDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  // Hides on the way down and returns after a clear scroll back up, in the
  // colours of the scene below it. Written to the DOM, so scrolling never
  // re-renders React.
  useEffect(() => {
    let last = window.scrollY;
    let climbed = 0;
    let under: Element | undefined;
    let frame = 0;
    const paint = () => {
      frame = 0;
      const el = root.current;
      if (!el || el.hasAttribute("data-away")) return;
      const next = document
        .elementsFromPoint?.(window.innerWidth / 2, 40)
        .find((hit) => !el.contains(hit))
        ?.closest(".scene, .uses-world");
      if (!next || next === under) return;
      under = next;
      const style = getComputedStyle(next);
      el.style.setProperty("--bar", style.getPropertyValue("--ink"));
      el.style.setProperty("--bar-ink", style.getPropertyValue("--bg"));
    };
    const onScroll = () => {
      const y = window.scrollY;
      climbed = y < last ? climbed + last - y : 0;
      last = y;
      if (y <= 80 || climbed > SHOW_AFTER)
        root.current?.removeAttribute("data-away");
      else if (climbed === 0) root.current?.setAttribute("data-away", "");
      frame ||= requestAnimationFrame(paint);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <header ref={root} className="home-header" data-open={open || undefined}>
      <div className="home-header-bar">
        <a href="/" aria-label="Linkwell" className="home-logo">
          Linkwell
        </a>
        <nav aria-label="Site" className="hidden lg:flex">
          {nav.map(([label, href]) => (
            <a key={href} href={href} className="home-header-link">
              {label}
            </a>
          ))}
        </nav>
        <a href="/linkwell-chat" className="home-header-link hidden sm:flex">
          Open chat
        </a>
        <a href="/login" className="home-header-cta">
          Sign in
        </a>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="home-menu"
          onClick={() => setOpen((o) => !o)}
          className="home-header-link lg:hidden"
        >
          {open ? "Close" : "Menu"}
        </button>
      </div>
      {open && (
        <nav id="home-menu" aria-label="Menu" className="home-menu lg:hidden">
          {[...nav, ["Open chat", "/linkwell-chat"] as const].map(
            ([label, href]) => (
              <a key={href} href={href} onClick={() => setOpen(false)}>
                {label}
              </a>
            ),
          )}
        </nav>
      )}
    </header>
  );
}
