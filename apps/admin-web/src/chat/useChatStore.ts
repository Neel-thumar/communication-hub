import type { ChannelDto } from "@hub/contracts";
import { useCallback, useEffect, useState } from "react";
import {
  defaultChatName,
  type Chat,
  type ChatSettings,
  type DeviceSession,
} from "./model";
import {
  clearState,
  emptyState,
  loadState,
  saveState,
  type StoredState,
} from "./storage";

export interface NewChatInput {
  channelId: string;
  token: string;
  name?: string;
  myDeviceId: string | null;
  myDeviceName: string | null;
  canSend: boolean;
}

function blankChat(input: NewChatInput): Chat {
  return {
    id: crypto.randomUUID(),
    channelId: input.channelId,
    token: input.token,
    name: input.name?.trim() || defaultChatName(input.channelId),
    emoji: "💬",
    accent: "",
    wallpaper: "dots",
    aliases: {},
    pinned: false,
    archived: false,
    muted: false,
    serverName: null,
    myDeviceId: input.myDeviceId,
    myDeviceName: input.myDeviceName,
    canSend: input.canSend,
    encrypted: false,
    lastSeen: null,
    preview: null,
    createdAt: new Date().toISOString(),
  };
}

export function useChatStore(storageKey: string) {
  const [state, setState] = useState<StoredState>(() => loadState(storageKey));

  useEffect(() => saveState(storageKey, state), [storageKey, state]);

  // Keep several open tabs of this page in step.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === storageKey) setState(loadState(storageKey));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [storageKey]);

  const addChat = useCallback((input: NewChatInput): Chat => {
    const chat = blankChat(input);
    setState((s) => ({ ...s, chats: [...s.chats, chat], activeId: chat.id }));
    return chat;
  }, []);

  const updateChat = useCallback((id: string, patch: Partial<Chat>) => {
    setState((s) => ({
      ...s,
      chats: s.chats.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }));
  }, []);

  const removeChat = useCallback((id: string) => {
    setState((s) => ({
      ...s,
      chats: s.chats.filter((c) => c.id !== id),
      activeId: s.activeId === id ? null : s.activeId,
    }));
  }, []);

  const setActive = useCallback((activeId: string | null) => {
    setState((s) => ({ ...s, activeId }));
  }, []);

  const updateSettings = useCallback((patch: Partial<ChatSettings>) => {
    setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
  }, []);

  /**
   * Device sign-in: make the chat list match the channels the server says the
   * device may use. Local choices (name, colour, nicknames...) survive; chats
   * for channels the device lost access to are dropped.
   */
  const syncChannels = useCallback(
    (session: DeviceSession, channels: ChannelDto[]) => {
      setState((s) => {
        // A different device signing in must not inherit someone's choices.
        const sameDevice =
          s.lastDeviceId === null || s.lastDeviceId === session.deviceId;
        const byChannel = new Map(
          (sameDevice ? s.chats : []).map((c) => [c.channelId, c]),
        );
        const canSend = session.scopes.includes("channel:publish");
        const chats = channels.map((channel) => {
          const existing = byChannel.get(channel.id);
          if (!existing) {
            return {
              ...blankChat({
                channelId: channel.id,
                token: session.token,
                name: channel.name,
                myDeviceId: session.deviceId,
                myDeviceName: session.deviceName,
                canSend,
              }),
              serverName: channel.name,
              encrypted: channel.encrypted === true,
            };
          }
          // Follow a server-side rename unless the person named it themselves.
          const followsServer =
            existing.serverName === null ||
            existing.name === existing.serverName;
          return {
            ...existing,
            token: session.token,
            myDeviceId: session.deviceId,
            myDeviceName: session.deviceName,
            canSend,
            // The server flag is authoritative for assigned channels.
            encrypted: channel.encrypted === true,
            serverName: channel.name,
            ...(followsServer && { name: channel.name }),
          };
        });
        const known = new Set(chats.map((c) => c.id));
        return {
          ...s,
          chats,
          lastDeviceId: session.deviceId,
          activeId: s.activeId && known.has(s.activeId) ? s.activeId : null,
        };
      });
    },
    [],
  );

  const setSession = useCallback((session: DeviceSession | null) => {
    setState((s) => ({ ...s, session }));
  }, []);

  /** Drops the token but keeps local choices for the same device's next sign-in. */
  const signOut = useCallback(() => {
    setState((s) => ({
      ...s,
      session: null,
      activeId: null,
      chats: s.chats.map((c) => ({ ...c, token: "" })),
    }));
  }, []);

  /** Signs out and forgets everything stored for this page. */
  const forgetEverything = useCallback(() => {
    clearState(storageKey);
    setState(emptyState);
  }, [storageKey]);

  return {
    ...state,
    addChat,
    updateChat,
    removeChat,
    setActive,
    updateSettings,
    syncChannels,
    setSession,
    signOut,
    forgetEverything,
  };
}
