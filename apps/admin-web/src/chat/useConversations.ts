import type { MessageDto, ReaderDto } from "@hub/contracts";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChatApiError, type ChatApi } from "./chatApi";
import { encryptText, envelopeKeyId } from "../lib/crypto";
import { getKey } from "../lib/keystore";
import { cmpCursor, mergeMessages, messageText, type Chat } from "./model";

export interface Pending {
  localId: string;
  /** What the person typed (never the ciphertext). */
  text: string;
  replyTo?: string;
  state: "sending" | "failed";
  at: string;
  error?: string;
}

export interface Conv {
  status: "loading" | "ready" | "error";
  error: string | null;
  /** Polling stopped (bad token or chat); only the user can fix it. */
  fatal: boolean;
  messages: MessageDto[];
  readers: ReaderDto[];
  names: Record<string, string>;
  olderCursor: string | null;
  loadingOlder: boolean;
  pending: Pending[];
}

const blank: Conv = {
  status: "loading",
  error: null,
  fatal: false,
  messages: [],
  readers: [],
  names: {},
  olderCursor: null,
  loadingOlder: false,
  pending: [],
};

const pageSize = 50;
const activeEveryMs = 3000;
const backgroundEveryMs = 20_000;
const maxBackoffMs = 30_000;

interface Options {
  chats: Chat[];
  activeId: string | null;
  api: ChatApi;
  /** Polling only runs while the tab is visible. */
  visible: boolean;
  patchChat: (id: string, patch: Partial<Chat>) => void;
}

/**
 * Keeps every saved chat's messages fresh. The open chat is polled quickly and
 * counts as read; the others are only peeked at (never marked read) and slowly.
 */
export function useConversations({
  chats,
  activeId,
  api,
  visible,
  patchChat,
}: Options) {
  const [convs, setConvs] = useState<Record<string, Conv>>({});
  // Bumped by retry() to restart the open chat's polling after a fatal stop.
  const [epoch, setEpoch] = useState(0);
  const chatsRef = useRef(chats);
  const convsRef = useRef(convs);
  useEffect(() => {
    chatsRef.current = chats;
    convsRef.current = convs;
  });

  const patchConv = useCallback(
    (id: string, change: (conv: Conv) => Partial<Conv>) => {
      // A response for a chat removed meanwhile is dropped.
      if (!chatsRef.current.some((c) => c.id === id)) return;
      setConvs((all) => {
        const conv = all[id] ?? blank;
        const next = { ...conv, ...change(conv) };
        convsRef.current = { ...all, [id]: next };
        return convsRef.current;
      });
    },
    [],
  );

  const fail = useCallback(
    (id: string, error: unknown) => {
      const e =
        error instanceof ChatApiError
          ? error
          : new ChatApiError("other", "Something went wrong.");
      patchConv(id, (conv) => ({
        status: conv.messages.length > 0 ? conv.status : "error",
        error: e.message,
        fatal: e.fatal,
      }));
      return e;
    },
    [patchConv],
  );

  /** Newest page. Not a peek when the chat is open: that is what marks it read. */
  const fetchNewest = useCallback(
    async (chat: Chat, peek: boolean) => {
      const page = await api.list(chat.token, chat.channelId, {
        limit: pageSize,
        peek,
      });
      patchConv(chat.id, (conv) => ({
        status: "ready",
        error: null,
        fatal: false,
        messages: mergeMessages(conv.messages, page.messages),
        readers: page.readers ?? conv.readers,
        names: {
          ...conv.names,
          ...Object.fromEntries(
            (page.devices ?? []).map((d) => [d.id, d.name]),
          ),
        },
        // Only the first load decides how far back history goes.
        olderCursor:
          conv.messages.length === 0 ? page.nextCursor : conv.olderCursor,
      }));
    },
    [api, patchConv],
  );

  /** New messages since the last one we hold; drains in pages of 100. */
  const fetchNew = useCallback(
    async (chat: Chat, peek: boolean) => {
      for (;;) {
        const have = convsRef.current[chat.id]?.messages.at(-1);
        if (!have) return fetchNewest(chat, peek);
        const page = await api.list(chat.token, chat.channelId, {
          after: have.cursor,
          limit: 100,
          peek,
        });
        patchConv(chat.id, (conv) => ({
          status: "ready",
          error: null,
          messages: mergeMessages(conv.messages, page.messages),
          readers: page.readers ?? conv.readers,
          names: {
            ...conv.names,
            ...Object.fromEntries(
              (page.devices ?? []).map((d) => [d.id, d.name]),
            ),
          },
        }));
        if (page.messages.length < 100) return;
      }
    },
    [api, fetchNewest, patchConv],
  );

  const active = chats.find((c) => c.id === activeId) ?? null;
  const activeKey = active ? `${active.id}:${active.token}` : null;

  // The open chat: refresh (and mark read) at once, then poll.
  useEffect(() => {
    if (!activeKey || !visible) return;
    const id = activeKey.split(":")[0]!;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    const run = async (first: boolean) => {
      const chat = chatsRef.current.find((c) => c.id === id);
      if (!chat || cancelled) return;
      try {
        await (first ? fetchNewest(chat, false) : fetchNew(chat, false));
        failures = 0;
      } catch (error) {
        failures += 1;
        if (fail(id, error).fatal) return;
      }
      if (!cancelled) {
        timer = setTimeout(
          () => void run(false),
          Math.min(activeEveryMs * 2 ** failures, maxBackoffMs),
        );
      }
    };
    void run(true);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeKey, visible, epoch, fetchNewest, fetchNew, fail]);

  // Other chats: a slow peek so previews and unread badges stay current.
  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    const sweep = async () => {
      for (const chat of chatsRef.current) {
        if (cancelled || chat.id === activeId) continue;
        const conv = convsRef.current[chat.id];
        if (conv?.fatal) continue;
        try {
          await fetchNew(chat, true);
        } catch (error) {
          fail(chat.id, error);
        }
      }
    };
    void sweep();
    const timer = setInterval(() => void sweep(), backgroundEveryMs);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [activeId, visible, chats.length, fetchNew, fail]);

  // Previews, and "seen" for the open chat while the tab is in view.
  useEffect(() => {
    for (const chat of chats) {
      const newest = convs[chat.id]?.messages.at(-1);
      if (!newest) continue;
      const patch: Partial<Chat> = {};
      const sealed = envelopeKeyId(messageText(newest)) !== null;
      // A token-page chat has no server flag: an envelope means encrypted.
      if (sealed && !chat.encrypted && chat.serverName === null) {
        patch.encrypted = true;
      }
      if (chat.preview?.at !== newest.createdAt) {
        patch.preview = {
          // Never persist plaintext of an encrypted chat in saved previews.
          text: sealed ? "🔒 Encrypted message" : messageText(newest),
          at: newest.createdAt,
          mine: newest.senderDeviceId === chat.myDeviceId,
        };
      }
      if (
        chat.id === activeId &&
        visible &&
        (chat.lastSeen === null || cmpCursor(newest.cursor, chat.lastSeen) > 0)
      ) {
        patch.lastSeen = newest.cursor;
      }
      if (Object.keys(patch).length > 0) patchChat(chat.id, patch);
    }
  }, [convs, chats, activeId, visible, patchChat]);

  const send = useCallback(
    async (chat: Chat, text: string, retryId?: string, replyTo?: string) => {
      const localId = retryId ?? crypto.randomUUID();
      const entry: Pending = {
        localId,
        text,
        ...(replyTo && { replyTo }),
        state: "sending",
        at: new Date().toISOString(),
      };
      patchConv(chat.id, (conv) => ({
        pending: retryId
          ? conv.pending.map((p) =>
              p.localId === retryId ? { ...p, state: "sending" } : p,
            )
          : [...conv.pending, entry],
      }));
      try {
        let wire = text;
        if (chat.encrypted) {
          const key = getKey(chat.channelId);
          if (!key)
            throw new ChatApiError("invalid", "Add the chat key first.");
          wire = await encryptText(key, text);
        }
        const message = await api.send(
          chat.token,
          chat.channelId,
          wire,
          replyTo,
        );
        patchConv(chat.id, (conv) => ({
          messages: mergeMessages(conv.messages, [message]),
          pending: conv.pending.filter((p) => p.localId !== localId),
        }));
      } catch (error) {
        const e =
          error instanceof ChatApiError
            ? error
            : new ChatApiError("other", "Couldn't send.");
        if (e.kind === "forbidden") patchChat(chat.id, { canSend: false });
        patchConv(chat.id, (conv) => ({
          pending: conv.pending.map((p) =>
            p.localId === localId
              ? { ...p, state: "failed", error: e.message }
              : p,
          ),
        }));
      }
    },
    [api, patchChat, patchConv],
  );

  const discardPending = useCallback(
    (chatId: string, localId: string) =>
      patchConv(chatId, (conv) => ({
        pending: conv.pending.filter((p) => p.localId !== localId),
      })),
    [patchConv],
  );

  const loadOlder = useCallback(
    async (chat: Chat) => {
      const conv = convsRef.current[chat.id];
      if (!conv?.olderCursor || conv.loadingOlder) return;
      patchConv(chat.id, () => ({ loadingOlder: true }));
      try {
        const page = await api.list(chat.token, chat.channelId, {
          limit: pageSize,
          before: conv.olderCursor,
        });
        patchConv(chat.id, (c) => ({
          messages: mergeMessages(c.messages, page.messages),
          olderCursor: page.nextCursor,
          loadingOlder: false,
        }));
      } catch (error) {
        patchConv(chat.id, () => ({ loadingOlder: false }));
        fail(chat.id, error);
      }
    },
    [api, fail, patchConv],
  );

  const retry = useCallback(
    async (chat: Chat) => {
      patchConv(chat.id, () => ({
        status: "loading",
        error: null,
        fatal: false,
      }));
      if (chat.id === activeId) return setEpoch((n) => n + 1);
      try {
        await fetchNewest(chat, true);
      } catch (error) {
        fail(chat.id, error);
      }
    },
    [activeId, fail, fetchNewest, patchConv],
  );

  return { convs, send, discardPending, loadOlder, retry };
}
