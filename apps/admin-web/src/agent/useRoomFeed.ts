import type { AgentMessageDto, AgentRoomDto, AgentSlot } from "@hub/contracts";
import { useEffect, useState } from "react";
import { AgentApiError, type AgentApi } from "./agentApi";

export interface RoomFeed {
  room: AgentRoomDto | null;
  messages: AgentMessageDto[];
  /** Who wrote the newest message; also known when `collect` is off. */
  lastFrom: AgentSlot | null;
  /** The watch secret no longer works (room ended and was removed, or wrong). */
  gone: boolean;
  error: string | null;
}

function visible(): Promise<void> {
  if (typeof document === "undefined" || !document.hidden) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const on = () => {
      if (!document.hidden) {
        document.removeEventListener("visibilitychange", on);
        resolve();
      }
    };
    document.addEventListener("visibilitychange", on);
  });
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(t);
      resolve();
    });
  });

/**
 * Follows a room through the watch API with long-polls (one open request at
 * a time, paused while the tab is hidden). `collect` keeps the messages; the
 * create page only needs the room's status.
 */
export function useRoomFeed(
  api: AgentApi,
  secret: string | null,
  { collect, waitSeconds = 20 }: { collect: boolean; waitSeconds?: number },
): RoomFeed & { refresh(): void } {
  const [feed, setFeed] = useState<RoomFeed>({
    room: null,
    messages: [],
    lastFrom: null,
    gone: false,
    error: null,
  });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!secret) return;
    const controller = new AbortController();
    const { signal } = controller;
    let after: string | null = null;
    let first = true;
    // Reset when the secret changes (a new room).
    setFeed({
      room: null,
      messages: [],
      lastFrom: null,
      gone: false,
      error: null,
    });
    void (async () => {
      while (!signal.aborted) {
        await visible();
        if (signal.aborted) return;
        try {
          const askedAt = Date.now();
          const wasFirst = first;
          const page = await api.watch(secret, {
            after,
            wait: first ? 0 : waitSeconds,
            signal,
          });
          first = false;
          after = page.nextCursor ?? after;
          setFeed((prev) => ({
            room: page.room,
            messages:
              collect && page.messages.length > 0
                ? [...prev.messages, ...page.messages]
                : prev.messages,
            lastFrom: page.messages.at(-1)?.from ?? prev.lastFrom,
            gone: false,
            error: null,
          }));
          if (page.more) continue;
          // A closed or expired room gets no more messages.
          if (page.room.status === "closed" || page.room.status === "expired") {
            return;
          }
          // A long-poll that came back at once with nothing new (a proxy that
          // doesn't hold requests, a burst of joins) must not become a tight
          // loop against the server.
          if (
            !wasFirst &&
            page.messages.length === 0 &&
            Date.now() - askedAt < 1000
          ) {
            await sleep(2000, signal);
          }
        } catch (err) {
          if (signal.aborted) return;
          if (err instanceof AgentApiError && err.status === 401) {
            setFeed((prev) => ({ ...prev, gone: true, error: null }));
            return;
          }
          setFeed((prev) => ({
            ...prev,
            error: err instanceof Error ? err.message : "Something went wrong.",
          }));
          await sleep(4000, signal);
        }
      }
    })();
    return () => controller.abort();
  }, [api, secret, collect, waitSeconds, tick]);

  return { ...feed, refresh: () => setTick((t) => t + 1) };
}

/** The current time, re-rendering every second (for countdowns). */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}
