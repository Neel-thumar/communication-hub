import {
  defaultSettings,
  normalizeChat,
  type Chat,
  type ChatSettings,
  type DeviceSession,
} from "./model";

/** Key names predate the Linkwell rename; kept so saved sessions survive. */
/** Token-and-chat-ID page, and the device sign-in page: separate data. */
export const storageKeys = {
  token: "commut-chat:v1",
  device: "commut-chat:device:v1",
} as const;

export interface StoredState {
  chats: Chat[];
  settings: ChatSettings;
  activeId: string | null;
  /** Only used by the device sign-in page. */
  session: DeviceSession | null;
  /** Who last signed in, so a different device starts with a clean slate. */
  lastDeviceId: string | null;
}

export const emptyState: StoredState = {
  chats: [],
  settings: defaultSettings,
  activeId: null,
  session: null,
  lastDeviceId: null,
};

/** Storage can be blocked or corrupt; the page must still work without it. */
export function loadState(key: string): StoredState {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return emptyState;
    const parsed = JSON.parse(raw) as Partial<StoredState>;
    const chats = Array.isArray(parsed.chats)
      ? parsed.chats
          .filter(
            (c) => c && typeof c.id === "string" && typeof c.token === "string",
          )
          .map(normalizeChat)
      : [];
    const session = parsed.session;
    return {
      chats,
      settings: { ...defaultSettings, ...parsed.settings },
      activeId: chats.find((c) => c.id === parsed.activeId)?.id ?? null,
      session: session && typeof session.token === "string" ? session : null,
      lastDeviceId:
        typeof parsed.lastDeviceId === "string" ? parsed.lastDeviceId : null,
    };
  } catch {
    return emptyState;
  }
}

export function saveState(key: string, state: StoredState): void {
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // Quota or privacy mode: keep working in memory.
  }
}

export function clearState(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Nothing to clear.
  }
}
