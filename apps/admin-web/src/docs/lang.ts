import { useSyncExternalStore } from "react";

export const langs = ["curl", "Python", "JavaScript"] as const;
export type Lang = (typeof langs)[number];

const key = "linkwell-docs-lang";
const listeners = new Set<() => void>();

function stored(): Lang {
  try {
    const value = localStorage.getItem(key);
    return langs.find((l) => l === value) ?? "curl";
  } catch {
    return "curl"; // Storage can be blocked; the choice then lasts one visit.
  }
}
let current: Lang | null = null;

export function setLang(next: Lang) {
  current = next;
  try {
    localStorage.setItem(key, next);
  } catch {
    // Kept in memory only.
  }
  listeners.forEach((listener) => listener());
}

/** One choice for every example on every page. */
export function useLang(): Lang {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => (current ??= stored()),
  );
}
