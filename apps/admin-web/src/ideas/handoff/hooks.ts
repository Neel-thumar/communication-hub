import {
  useLayoutEffect,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { decryptText, encryptText } from "../../lib/crypto";
import type { Key, Letter } from "./post-state";

export interface Draft {
  /** What this was made from, to know when it is out of date. */
  readonly from: string;
  readonly payload: string;
}

/** What would go into the tube right now: the text, or its real ciphertext. */
export function usePayload(
  text: string,
  key: Key,
  locked: boolean,
  /** Changes after each sending: every message gets a fresh random start. */
  round: number,
): Draft | "failed" | null {
  const [draft, setDraft] = useState<Draft | "failed" | null>(null);
  useEffect(() => {
    if (!locked || !text) return;
    let live = true;
    encryptText(key.key, text).then(
      (payload) => live && setDraft({ from: text + key.kid, payload }),
      () => live && setDraft("failed"),
    );
    return () => {
      live = false;
    };
  }, [text, key, locked, round]);
  return locked && text ? draft : { from: text + key.kid, payload: text };
}

/**
 * Really tries to open each sealed letter with the keys somebody has. Open
 * letters are just themselves. Null: could not be read.
 */
export function useReadings(
  letters: readonly Letter[],
  keys: readonly Key[],
  side: "payload" | "onward",
): ReadonlyMap<string, string | null> {
  const [read, setRead] = useState<ReadonlyMap<string, string | null>>(
    new Map(),
  );
  useEffect(() => {
    let live = true;
    void Promise.all(
      letters.map(async (l) => {
        const text = l[side];
        if (l.kid === null) return [text, text] as const;
        for (const k of keys) {
          const plain = await decryptText(k.key, text);
          if (plain !== null) return [text, plain] as const;
        }
        return [text, null] as const;
      }),
    ).then((list) => live && setRead(new Map(list)));
    return () => {
      live = false;
    };
  }, [letters, keys, side]);
  return read;
}

/** Turns one text into the other, letter by letter, when `turn` changes. */
export function useScramble(text: string, turn: boolean, still: boolean) {
  const [shown, setShown] = useState<{ old: string; n: number } | null>(null);
  const before = useRef({ text, turn });
  useEffect(() => {
    const { text: old, turn: was } = before.current;
    before.current = { text, turn };
    if (was === turn || still) return;
    let n = 0;
    const id = setInterval(() => {
      n++;
      setShown(n < 18 ? { old, n } : null);
      if (n >= 18) clearInterval(id);
    }, 32);
    return () => {
      clearInterval(id);
      setShown(null);
    };
  }, [text, turn, still]);
  if (!shown) return text;
  const cut = (s: string) => Math.ceil((s.length * shown.n) / 18);
  return text.slice(0, cut(text)) + shown.old.slice(cut(shown.old));
}

/**
 * Where the stops are, measured from the top of the building, so the capsule
 * and the key fall through the real page however long it is.
 */
export function useStops(
  building: RefObject<HTMLElement | null>,
  stops: Record<
    "hand" | "mouth" | "window" | "end",
    RefObject<HTMLElement | null>
  >,
) {
  const [at, setAt] = useState({ hand: 0, mouth: 0, window: 0, end: 0 });
  const { hand, mouth, window: middle, end } = stops;
  // Before the first paint: the desk is drawn from here on.
  useLayoutEffect(() => {
    const el = building.current;
    if (!el) return;
    const top = (r: RefObject<HTMLElement | null>) =>
      Math.round(
        (r.current?.getBoundingClientRect().top ?? 0) -
          el.getBoundingClientRect().top,
      );
    const measure = () =>
      setAt((old) => {
        const now = {
          hand: top(hand),
          mouth: top(mouth),
          window: top(middle),
          end: top(end),
        };
        return old.hand === now.hand &&
          old.mouth === now.mouth &&
          old.window === now.window &&
          old.end === now.end
          ? old
          : now;
      });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [building, hand, mouth, middle, end]);
  return at;
}

/**
 * Scrolls along with an element while `on`. Only after somebody asked for it,
 * and any wheel, touch or key gives the page back at once.
 */
export function useRide(
  on: boolean,
  target: RefObject<HTMLElement | null>,
  stop: () => void,
) {
  const end = useRef(stop);
  useEffect(() => {
    end.current = stop;
  });
  useEffect(() => {
    if (!on) return;
    let frame = 0;
    const follow = () => {
      const el = target.current;
      if (el) {
        const box = el.getBoundingClientRect();
        const off = box.top + box.height / 2 - window.innerHeight * 0.5;
        if (Math.abs(off) > 1)
          window.scrollTo({
            top: window.scrollY + off * 0.16,
            behavior: "instant",
          });
      }
      frame = requestAnimationFrame(follow);
    };
    frame = requestAnimationFrame(follow);
    const leave = () => end.current();
    const events = ["wheel", "touchstart", "keydown", "mousedown"] as const;
    for (const e of events)
      window.addEventListener(e, leave, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      for (const e of events) window.removeEventListener(e, leave);
    };
  }, [on, target]);
}
