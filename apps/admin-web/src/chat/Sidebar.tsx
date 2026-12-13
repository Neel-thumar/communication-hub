import { useState } from "react";
import type { Conv } from "./useConversations";
import { accentColor, chatSortKey } from "./theme";
import {
  countUnread,
  formatListTime,
  type Chat,
  type ChatSettings,
} from "./model";
import {
  Avatar,
  BellOffIcon,
  GearIcon,
  IconButton,
  PinIcon,
  PlusIcon,
  SearchIcon,
  UserIcon,
} from "./ui";

export function Sidebar({
  chats,
  convs,
  activeId,
  settings,
  mode,
  deviceName,
  onSelect,
  onNew,
  onSettings,
  onAccount,
}: {
  chats: Chat[];
  convs: Record<string, Conv>;
  activeId: string | null;
  settings: ChatSettings;
  mode: "device" | "token";
  deviceName: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onSettings: () => void;
  onAccount: () => void;
}) {
  const [showHidden, setShowHidden] = useState(false);
  const [filter, setFilter] = useState("");
  const needle = filter.trim().toLowerCase();
  const hiddenCount = chats.filter((c) => c.archived).length;
  const sorted = chats
    .filter((c) => showHidden || !c.archived)
    .filter(
      (c) =>
        !needle ||
        c.name.toLowerCase().includes(needle) ||
        (c.preview?.text.toLowerCase().includes(needle) ?? false),
    )
    .sort((a, b) => chatSortKey(b).localeCompare(chatSortKey(a)));
  return (
    <aside className="flex h-full min-h-0 flex-col overflow-hidden bg-[var(--cc-panel)]">
      <header className="flex shrink-0 items-center justify-between gap-2 px-4 pt-4 pb-2">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight">Linkwell Chat</h1>
          {deviceName && (
            <p className="truncate text-xs text-[var(--cc-muted)]">
              Signed in as {deviceName}
            </p>
          )}
        </div>
        <div className="flex gap-1">
          {mode === "device" && (
            <IconButton label="Your device" onClick={onAccount}>
              <UserIcon />
            </IconButton>
          )}
          <IconButton label="Chat settings" onClick={onSettings}>
            <GearIcon />
          </IconButton>
          {mode === "token" && (
            <IconButton
              label="New chat"
              onClick={onNew}
              className="!bg-[var(--cc-accent)] !text-white hover:!brightness-110"
            >
              <PlusIcon />
            </IconButton>
          )}
        </div>
      </header>
      {chats.length > 3 && (
        <div className="shrink-0 px-3 pb-2">
          <label className="flex items-center gap-2 rounded-full bg-[var(--cc-panel-2)] px-3 py-1.5 text-sm focus-within:ring-2 focus-within:ring-[var(--cc-accent)]">
            <SearchIcon className="size-4 text-[var(--cc-muted)]" />
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setFilter("")}
              aria-label="Search chats"
              placeholder="Search chats"
              className="min-w-0 flex-1 bg-transparent outline-none placeholder:text-[var(--cc-muted)]"
            />
          </label>
        </div>
      )}
      <nav
        aria-label="Chats"
        className="cc-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-3"
      >
        {sorted.length === 0 && needle && (
          <p className="mt-6 text-center text-sm text-[var(--cc-muted)]">
            No chats match “{filter.trim()}”.
          </p>
        )}
        {sorted.length === 0 && !needle && mode === "device" && (
          <div className="mx-2 mt-6 rounded-2xl border border-dashed border-[var(--cc-border)] p-6 text-center">
            <div className="text-3xl">📭</div>
            <p className="mt-2 font-medium">No chats yet</p>
            <p className="mt-1 text-sm text-[var(--cc-muted)]">
              Ask an admin to give this device access to a chat. It will show up
              here by itself.
            </p>
          </div>
        )}
        {sorted.length === 0 && !needle && mode === "token" && (
          <div className="mx-2 mt-6 rounded-2xl border border-dashed border-[var(--cc-border)] p-6 text-center">
            <div className="text-3xl">💬</div>
            <p className="mt-2 font-medium">No chats yet</p>
            <p className="mt-1 text-sm text-[var(--cc-muted)]">
              Add a token and a chat ID to start talking.
            </p>
            <button
              type="button"
              onClick={onNew}
              className="mt-4 rounded-full bg-[var(--cc-accent)] px-4 py-2 text-sm font-medium text-white"
            >
              Start a chat
            </button>
          </div>
        )}
        <ul className="space-y-0.5">
          {sorted.map((chat) => {
            const conv = convs[chat.id];
            const unread = conv
              ? countUnread(conv.messages, chat.lastSeen, chat.myDeviceId)
              : 0;
            const selected = chat.id === activeId;
            return (
              <li key={chat.id}>
                <button
                  type="button"
                  onClick={() => onSelect(chat.id)}
                  aria-current={selected ? "true" : undefined}
                  className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition ${selected ? "bg-[var(--cc-hover)]" : "hover:bg-[var(--cc-panel-2)]"}`}
                >
                  <Avatar
                    emoji={chat.emoji}
                    color={accentColor(chat.accent || settings.accent)}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="flex min-w-0 items-center gap-1 font-medium">
                        <span className="truncate">{chat.name}</span>
                        {chat.pinned && (
                          <PinIcon className="size-3.5 text-[var(--cc-muted)]" />
                        )}
                      </span>
                      {chat.preview && (
                        <time
                          dateTime={chat.preview.at}
                          className={`shrink-0 text-xs ${unread > 0 ? "font-semibold text-[var(--cc-accent)]" : "text-[var(--cc-muted)]"}`}
                        >
                          {formatListTime(chat.preview.at, settings.timeFormat)}
                        </time>
                      )}
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-2">
                      <span className="truncate text-sm text-[var(--cc-muted)]">
                        {conv?.fatal
                          ? "⚠ " + conv.error
                          : chat.preview
                            ? `${chat.preview.mine ? "You: " : ""}${chat.preview.text}`
                            : conv?.status === "loading" || !conv
                              ? "Loading…"
                              : "No messages yet"}
                      </span>
                      {chat.muted && unread === 0 && (
                        <BellOffIcon className="size-4 shrink-0 text-[var(--cc-muted)]" />
                      )}
                      {unread > 0 && (
                        <span
                          aria-label={`${unread} unread`}
                          className={`grid h-5 min-w-5 shrink-0 place-items-center rounded-full px-1.5 text-xs font-semibold text-white ${chat.muted ? "bg-[var(--cc-muted)]" : "bg-[var(--cc-accent)]"}`}
                        >
                          {unread > 99 ? "99+" : unread}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {hiddenCount > 0 && (
          <button
            type="button"
            onClick={() => setShowHidden((v) => !v)}
            className="mx-auto mt-3 block rounded-full px-3 py-1 text-xs text-[var(--cc-muted)] hover:bg-[var(--cc-panel-2)]"
          >
            {showHidden ? "Hide" : "Show"} {hiddenCount} hidden chat
            {hiddenCount > 1 ? "s" : ""}
          </button>
        )}
      </nav>
    </aside>
  );
}
