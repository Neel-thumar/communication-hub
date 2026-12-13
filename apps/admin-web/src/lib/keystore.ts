import { useEffect, useState, useSyncExternalStore } from "react";
import { keyIdOf } from "./crypto";

/**
 * Channel keys live only in this browser, never on the server. Per channel the
 * person chooses: remember (localStorage) or keep in memory until the tab
 * closes. Keys are never part of the chat state saved by the chat page.
 */
const storageKey = "linkwell:keys:v1";
const memory = new Map<string, string>();
const listeners = new Set<() => void>();
let version = 0;

function readSaved(): Record<string, string> {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey) ?? "{}") as unknown;
    return typeof raw === "object" && raw !== null && !Array.isArray(raw)
      ? (raw as Record<string, string>)
      : {};
  } catch {
    return {};
  }
}

function writeSaved(saved: Record<string, string>) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(saved));
  } catch {
    // Storage blocked: the key then only lives in memory.
  }
}

function changed() {
  version += 1;
  for (const listener of listeners) listener();
}

export function getKey(channelId: string): string | null {
  return memory.get(channelId) ?? readSaved()[channelId] ?? null;
}

export function isRemembered(channelId: string): boolean {
  return Object.hasOwn(readSaved(), channelId);
}

export function setKey(channelId: string, key: string, remember: boolean) {
  const saved = readSaved();
  delete saved[channelId];
  memory.delete(channelId);
  if (remember) {
    saved[channelId] = key;
    writeSaved(saved);
  } else {
    writeSaved(saved);
    memory.set(channelId, key);
  }
  changed();
}

export function forgetKey(channelId: string) {
  const saved = readSaved();
  delete saved[channelId];
  writeSaved(saved);
  memory.delete(channelId);
  changed();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === storageKey) changed();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** The channel's key (or null); re-renders when it is added or removed. */
export function useChannelKey(channelId: string): string | null {
  return useSyncExternalStore(
    subscribe,
    () => getKey(channelId),
    () => null,
  );
}

/** Changes whenever any key changes; lets caches know to recompute. */
export function keyVersion(): number {
  return version;
}

/** The short id of `key` (computed asynchronously), or null until known. */
export function useKeyId(key: string | null): string | null {
  const [info, setInfo] = useState<{ key: string; id: string } | null>(null);
  useEffect(() => {
    if (!key) return;
    let live = true;
    void keyIdOf(key).then((id) => {
      if (live) setInfo({ key, id });
    });
    return () => {
      live = false;
    };
  }, [key]);
  return key && info?.key === key ? info.id : null;
}
