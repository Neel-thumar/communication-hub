import { useCallback, useEffect, useMemo, useState } from "react";
import { AccountDialog } from "./AccountDialog";
import { ChatApiError, createChatApi, type ChatApi } from "./chatApi";
import { LoginScreen } from "./LoginScreen";
import { ConversationView } from "./ConversationView";
import { CustomizeChatDialog, SettingsDialog } from "./CustomizeDialogs";
import { NewChatDialog } from "./NewChatDialog";
import { Sidebar } from "./Sidebar";
import { accentColor, bubbleRadius, textSizes } from "./theme";
import { storageKeys } from "./storage";
import { useChatStore } from "./useChatStore";
import { useConversations } from "./useConversations";
import "./chat.css";

function useVisible(): boolean {
  const [visible, setVisible] = useState(
    () => document.visibilityState !== "hidden",
  );
  useEffect(() => {
    const on = () => setVisible(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
  return visible;
}

function useDark(choice: "system" | "light" | "dark"): boolean {
  const query = "(prefers-color-scheme: dark)";
  const [system, setSystem] = useState(
    () => window.matchMedia?.(query).matches ?? false,
  );
  useEffect(() => {
    const media = window.matchMedia?.(query);
    if (!media) return;
    const on = () => setSystem(media.matches);
    media.addEventListener("change", on);
    return () => media.removeEventListener("change", on);
  }, []);
  return choice === "system" ? system : choice === "dark";
}

const defaultApi = createChatApi();

// Key name predates the Linkwell rename; kept so saved widths survive.
const sidebarKey = "commut-chat:sidebar-width";
const sidebarMin = 260;
const sidebarMax = 560;
const sidebarDefault = 352;
const clampWidth = (n: number) =>
  Math.min(sidebarMax, Math.max(sidebarMin, Math.round(n)));

/** Sidebar width the visitor dragged to; kept in this browser only. */
function useSidebarWidth() {
  const [width, setWidth] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(sidebarKey));
      return saved ? clampWidth(saved) : sidebarDefault;
    } catch {
      return sidebarDefault;
    }
  });
  const commit = useCallback((next: number) => {
    const value = clampWidth(next);
    setWidth(value);
    try {
      localStorage.setItem(sidebarKey, String(value));
    } catch {
      /* storage blocked: the width just won't persist */
    }
  }, []);
  return [width, commit] as const;
}

function ResizeHandle({
  width,
  onResize,
}: {
  width: number;
  onResize: (w: number) => void;
}) {
  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    const startX = e.clientX;
    const startW = width;
    const move = (ev: PointerEvent) => onResize(startW + ev.clientX - startX);
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    };
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize chat list"
      aria-valuenow={width}
      aria-valuemin={sidebarMin}
      aria-valuemax={sidebarMax}
      tabIndex={0}
      title="Drag to resize, double-click to reset"
      onPointerDown={onPointerDown}
      onDoubleClick={() => onResize(sidebarDefault)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") onResize(width - 16);
        else if (e.key === "ArrowRight") onResize(width + 16);
        else return;
        e.preventDefault();
      }}
      className="group relative z-10 hidden w-0 shrink-0 cursor-col-resize md:block"
    >
      {/* Wide invisible hit area, thin visible line on hover/drag/focus. */}
      <div className="absolute inset-y-0 -left-1.5 w-3" />
      <div className="absolute inset-y-0 -left-px w-0.5 bg-transparent transition group-hover:bg-[var(--cc-accent)] group-focus-visible:bg-[var(--cc-accent)] group-active:bg-[var(--cc-accent)]" />
    </div>
  );
}

/** Public page: no admin login. A token plus a chat ID is all it takes. */
export function ChatApp({
  api = defaultApi,
  mode = "token",
}: {
  api?: ChatApi;
  /** "device": sign in as a device and get its channels. "token": a token and a chat ID, no sign-in. */
  mode?: "device" | "token";
}) {
  const store = useChatStore(storageKeys[mode]);
  const { settings, session } = store;
  const signedOut = mode === "device" && !session;
  // Without a session the saved chats hold no usable token: show none.
  const chats = useMemo(
    () => (signedOut ? [] : store.chats),
    [signedOut, store.chats],
  );
  const activeId = signedOut ? null : store.activeId;
  const [notice, setNotice] = useState<string | null>(null);
  const visible = useVisible();
  const dark = useDark(settings.theme);
  const { convs, send, discardPending, loadOlder, retry } = useConversations({
    chats,
    activeId,
    api,
    visible,
    patchChat: store.updateChat,
  });
  const [dialog, setDialog] = useState<
    "new" | "settings" | "customize" | "account" | null
  >(null);
  const [sidebarWidth, setSidebarWidth] = useSidebarWidth();
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const active = chats.find((c) => c.id === activeId) ?? null;
  const conv = active ? convs[active.id] : undefined;
  const accent = accentColor(active?.accent || settings.accent);

  // Device sign-in: keep the chat list in step with what the admin assigned.
  const refreshChannels = useCallback(async () => {
    if (!session) return;
    try {
      const response = await api.channels(session.token);
      const next = {
        ...session,
        deviceName: response.device.name,
        scopes: response.scopes,
        expiresAt: response.expiresAt,
      };
      store.setSession(next);
      store.syncChannels(next, response.channels);
    } catch (error) {
      if (error instanceof ChatApiError && error.kind === "auth") {
        store.signOut();
        setDialog(null);
        setNotice("You were signed out: the token expired or was revoked.");
        return;
      }
      throw error;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, session, store.setSession, store.syncChannels, store.signOut]);

  useEffect(() => {
    if (mode !== "device" || !session || !visible) return;
    const run = () => void refreshChannels().catch(() => undefined);
    run();
    const timer = setInterval(run, 60_000);
    return () => clearInterval(timer);
    // Re-run on sign-in and tab visibility only, not on every list change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, session?.token, visible]);

  useEffect(() => {
    document.title = active
      ? `${active.name} · Linkwell Chat`
      : "Linkwell Chat";
  }, [active]);

  const setDraft = useCallback(
    (value: string) =>
      active && setDrafts((d) => ({ ...d, [active.id]: value })),
    [active],
  );

  const style = useMemo(
    () =>
      ({
        "--cc-accent": accent,
        "--cc-r": bubbleRadius[settings.bubbleShape],
        "--cc-fs": textSizes[settings.textSize],
      }) as React.CSSProperties,
    [accent, settings.bubbleShape, settings.textSize],
  );

  if (signedOut) {
    return (
      <div
        className="cc fixed inset-0"
        data-theme={dark ? "dark" : "light"}
        style={style}
      >
        <LoginScreen
          api={api}
          notice={notice}
          onSignedIn={(next, response) => {
            setNotice(null);
            store.setSession(next);
            store.syncChannels(next, response.channels);
          }}
        />
      </div>
    );
  }

  return (
    <div
      className="cc fixed inset-0 flex"
      data-theme={dark ? "dark" : "light"}
      style={style}
    >
      <div
        style={{ "--cc-sw": `${sidebarWidth}px` } as React.CSSProperties}
        className={`h-full w-full shrink-0 border-r border-[var(--cc-border)] md:block md:w-[var(--cc-sw)] ${active ? "hidden" : "block"}`}
      >
        <Sidebar
          chats={chats}
          convs={convs}
          activeId={activeId}
          settings={settings}
          onSelect={store.setActive}
          mode={mode}
          deviceName={session?.deviceName ?? null}
          onNew={() => setDialog("new")}
          onSettings={() => setDialog("settings")}
          onAccount={() => setDialog("account")}
        />
      </div>
      <ResizeHandle width={sidebarWidth} onResize={setSidebarWidth} />

      <main
        className={`min-h-0 min-w-0 flex-1 ${active ? "block" : "hidden md:block"}`}
      >
        {active ? (
          <ConversationView
            key={active.id}
            api={api}
            chat={active}
            conv={conv}
            settings={settings}
            draft={drafts[active.id] ?? ""}
            onDraft={setDraft}
            onBack={() => store.setActive(null)}
            onCustomize={() => setDialog("customize")}
            onSend={(text, replyTo) =>
              void send(active, text, undefined, replyTo)
            }
            onRetrySend={(id, text, replyTo) =>
              void send(active, text, id, replyTo)
            }
            onDiscard={(id) => discardPending(active.id, id)}
            onLoadOlder={() => void loadOlder(active)}
            onRetryLoad={() => void retry(active)}
          />
        ) : (
          <div className="cc-wall cc-wall-dots grid h-full place-items-center p-6 text-center">
            <div className="cc-fade-in">
              <div className="text-5xl">💬</div>
              <h2 className="mt-3 text-xl font-semibold">Linkwell Chat</h2>
              <p className="mx-auto mt-1 max-w-xs text-sm text-[var(--cc-muted)]">
                Pick a chat, or add one with a token and a chat ID.
              </p>
            </div>
          </div>
        )}
      </main>

      {dialog === "account" && session && (
        <AccountDialog
          api={api}
          session={session}
          channelCount={chats.length}
          onRenamed={(name) => {
            store.setSession({ ...session, deviceName: name });
            void refreshChannels().catch(() => undefined);
          }}
          onRefresh={refreshChannels}
          onSignOut={() => {
            store.signOut();
            setDialog(null);
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === "new" && mode === "token" && (
        <NewChatDialog
          api={api}
          existing={chats}
          onClose={() => setDialog(null)}
          onCreate={(input) => {
            store.addChat(input);
            setDialog(null);
          }}
        />
      )}
      {dialog === "settings" && (
        <SettingsDialog
          settings={settings}
          onChange={store.updateSettings}
          onForget={() => {
            store.forgetEverything();
            setDialog(null);
          }}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === "customize" && active && (
        <CustomizeChatDialog
          chat={active}
          names={conv?.names ?? {}}
          canRemove={mode === "token"}
          onChange={(patch) => store.updateChat(active.id, patch)}
          onRemove={() => {
            store.removeChat(active.id);
            setDialog(null);
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
