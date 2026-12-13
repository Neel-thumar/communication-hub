import type { MessageDto } from "@hub/contracts";
import {
  Fragment,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  buildRows,
  deviceLabel,
  formatClock,
  formatFull,
  readersOf,
  type Chat,
  type ChatSettings,
  type Row,
} from "./model";
import { accentColor } from "./theme";
import type { ChatApi } from "./chatApi";
import { KeyDialog } from "./KeyDialog";
import { MembersDialog } from "./MembersDialog";
import { useMessageTexts, type ShownText } from "./useMessageTexts";
import type { Conv, Pending } from "./useConversations";
import {
  AlertIcon,
  Avatar,
  BackIcon,
  Button,
  CheckIcon,
  ChevronDownIcon,
  ClockIcon,
  CloseIcon,
  CopyIcon,
  DoubleCheckIcon,
  IconButton,
  InfoIcon,
  LockIcon,
  Modal,
  ReplyIcon,
  DownloadIcon,
  PaletteIcon,
  PeopleIcon,
  SearchIcon,
  SendIcon,
} from "./ui";

const maxChars = 2000;
const nearBottomPx = 96;

/** Text with http(s) links made clickable; everything else stays plain text. */
function Linkified({
  text,
  highlight = "",
}: {
  text: string;
  highlight?: string;
}) {
  return text.split(/(https?:\/\/[^\s<]+)/g).map((part, i) =>
    i % 2 === 1 ? (
      <a
        key={i}
        href={part}
        target="_blank"
        rel="noopener noreferrer nofollow"
        className="underline decoration-current/40 underline-offset-2 hover:decoration-current"
      >
        {part}
      </a>
    ) : (
      <Fragment key={i}>{marked(part, highlight)}</Fragment>
    ),
  );
}

/** Wraps case-insensitive matches of `query` in <mark>. */
function marked(text: string, query: string) {
  if (!query) return text;
  const lower = text.toLowerCase();
  const needle = query.toLowerCase();
  const out: React.ReactNode[] = [];
  let at = 0;
  for (
    let hit = lower.indexOf(needle);
    hit !== -1;
    hit = lower.indexOf(needle, at)
  ) {
    if (hit > at) out.push(text.slice(at, hit));
    out.push(
      <mark key={hit} className="rounded bg-amber-300 px-0.5 text-slate-900">
        {text.slice(hit, hit + needle.length)}
      </mark>,
    );
    at = hit + needle.length;
  }
  out.push(text.slice(at));
  return out;
}

function Ticks({ read, label }: { read: boolean; label: string }) {
  return (
    <span
      role="img"
      aria-label={label}
      className="inline-flex"
      style={{ color: read ? "var(--cc-read)" : undefined }}
    >
      {read ? (
        <DoubleCheckIcon className="size-4" />
      ) : (
        <CheckIcon className="size-4 opacity-80" />
      )}
    </span>
  );
}

export function ConversationView({
  api,
  chat,
  conv,
  settings,
  draft,
  onDraft,
  onBack,
  onCustomize,
  onSend,
  onRetrySend,
  onDiscard,
  onLoadOlder,
  onRetryLoad,
}: {
  api: ChatApi;
  chat: Chat;
  conv: Conv | undefined;
  settings: ChatSettings;
  draft: string;
  onDraft: (value: string) => void;
  onBack: () => void;
  onCustomize: () => void;
  onSend: (text: string, replyTo?: string) => void;
  onRetrySend: (localId: string, text: string, replyTo?: string) => void;
  onDiscard: (localId: string) => void;
  onLoadOlder: () => void;
  onRetryLoad: () => void;
}) {
  const messages = useMemo(() => conv?.messages ?? [], [conv?.messages]);
  const names = useMemo(() => conv?.names ?? {}, [conv?.names]);
  const readers = useMemo(() => conv?.readers ?? [], [conv?.readers]);
  const pending = conv?.pending ?? [];
  const [query, setQuery] = useState<string | null>(null);
  const needle = query?.trim() ?? "";
  const { key: chatKey, show } = useMessageTexts(chat.channelId, messages);
  const [keyOpen, setKeyOpen] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  // The message being answered, and the one just jumped to (briefly lit).
  const [replyId, setReplyId] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const byId = useMemo(
    () => new Map(messages.map((m) => [m.id, m])),
    [messages],
  );
  const replyTarget = replyId ? (byId.get(replyId) ?? null) : null;
  const shown = useMemo(
    () =>
      needle
        ? messages.filter((m) =>
            show(m).text.toLowerCase().includes(needle.toLowerCase()),
          )
        : messages,
    [messages, needle, show],
  );
  const rows = useMemo(
    () => buildRows(shown, chat.myDeviceId),
    [shown, chat.myDeviceId],
  );
  const [info, setInfo] = useState<string | null>(null);

  const scroller = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const lastHeight = useRef(0);
  const firstCursor = useRef<string | null>(null);
  const [away, setAway] = useState(false);

  const newest = messages.at(-1)?.cursor;
  const oldest = messages[0]?.cursor ?? null;
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (oldest !== firstCursor.current && firstCursor.current !== null) {
      // Older history was added above: keep what the reader was looking at.
      el.scrollTop += el.scrollHeight - lastHeight.current;
    } else if (stick.current) {
      el.scrollTo({
        top: el.scrollHeight,
        behavior: lastHeight.current === 0 ? "instant" : "smooth",
      });
    }
    firstCursor.current = oldest;
    lastHeight.current = el.scrollHeight;
  }, [newest, oldest, pending.length, conv?.status]);

  function onScroll() {
    const el = scroller.current;
    if (!el) return;
    const near =
      el.scrollHeight - el.scrollTop - el.clientHeight < nearBottomPx;
    stick.current = near;
    setAway(!near);
    lastHeight.current = el.scrollHeight;
  }

  const accent = accentColor(chat.accent || settings.accent);
  const label = (id: string) => deviceLabel(id, chat, names);
  const infoMessage = messages.find((m) => m.id === info) ?? null;

  const textarea = useRef<HTMLTextAreaElement>(null);
  function resize() {
    const el = textarea.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }
  useLayoutEffect(resize, [draft]);

  function submit() {
    const text = draft.trim();
    if (!text || !chat.canSend || needsKey) return;
    stick.current = true;
    onSend(text, replyTarget?.id);
    onDraft("");
    setReplyId(null);
  }
  function jumpTo(id: string) {
    const el = scroller.current?.querySelector(`[data-mid="${id}"]`);
    if (!(el instanceof HTMLElement)) return;
    el.scrollIntoView?.({ block: "center", behavior: "smooth" });
    setFlash(id);
    setTimeout(() => setFlash((f) => (f === id ? null : f)), 1500);
  }
  const needsKey = chat.encrypted && !chatKey;
  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
    const send = settings.enterToSend ? !e.shiftKey : e.ctrlKey || e.metaKey;
    if (send) {
      e.preventDefault();
      submit();
    }
  }

  const seen = readers.filter((r) => r.deviceId !== chat.myDeviceId);
  const subtitle = conv?.fatal
    ? "Disconnected"
    : conv?.error
      ? "Reconnecting…"
      : seen.length > 0
        ? `${seen.length + 1} people · live`
        : "Live";

  return (
    <section
      className={`cc-wall cc-wall-${chat.wallpaper} flex h-full min-h-0 flex-col ${settings.compact ? "cc-compact" : ""}`}
      aria-label={`Conversation: ${chat.name}`}
    >
      <header className="flex items-center gap-2 border-b border-[var(--cc-border)] bg-[var(--cc-panel)] px-2 py-2 sm:px-4">
        <IconButton
          label="Back to chats"
          onClick={onBack}
          className="md:hidden"
        >
          <BackIcon />
        </IconButton>
        <button
          type="button"
          onClick={onCustomize}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-1 text-left transition hover:bg-[var(--cc-panel-2)]"
        >
          <Avatar emoji={chat.emoji} color={accent} />
          <span className="min-w-0">
            <span className="block truncate font-semibold">{chat.name}</span>
            <span className="flex items-center gap-1.5 text-xs text-[var(--cc-muted)]">
              <span
                className={`size-1.5 rounded-full ${conv?.fatal ? "bg-rose-500" : conv?.error ? "bg-amber-500" : "bg-emerald-500"}`}
              />
              {subtitle}
            </span>
          </span>
        </button>
        {(chat.encrypted || chatKey) && (
          <IconButton
            label={chatKey ? "Chat key" : "Add chat key"}
            onClick={() => setKeyOpen(true)}
            className={chatKey ? "" : "text-amber-600"}
          >
            <LockIcon />
          </IconButton>
        )}
        <IconButton label="Members" onClick={() => setMembersOpen(true)}>
          <PeopleIcon />
        </IconButton>
        <IconButton
          label="Search in chat"
          onClick={() => setQuery((q) => (q === null ? "" : null))}
        >
          <SearchIcon />
        </IconButton>
        <IconButton
          label="Export chat"
          onClick={() => exportChat(chat, messages, label, settings, show)}
          disabled={messages.length === 0}
        >
          <DownloadIcon />
        </IconButton>
        <IconButton label="Customize chat" onClick={onCustomize}>
          <PaletteIcon />
        </IconButton>
      </header>
      {query !== null && (
        <div className="cc-fade-in flex items-center gap-3 border-b border-[var(--cc-border)] bg-[var(--cc-panel)] px-4 py-2">
          <SearchIcon className="text-[var(--cc-muted)]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setQuery(null)}
            aria-label="Search messages"
            placeholder="Search loaded messages"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--cc-muted)]"
          />
          {needle && (
            <span className="shrink-0 text-xs text-[var(--cc-muted)]">
              {shown.length} match{shown.length === 1 ? "" : "es"}
            </span>
          )}
          <IconButton label="Close search" onClick={() => setQuery(null)}>
            <CloseIcon className="size-4" />
          </IconButton>
        </div>
      )}

      <div className="relative min-h-0 flex-1">
        <div
          ref={scroller}
          onScroll={onScroll}
          role="log"
          aria-live="polite"
          aria-label="Messages"
          className="cc-scroll absolute inset-0 overflow-y-auto px-3 py-4 sm:px-6"
        >
          <div className="mx-auto flex max-w-3xl flex-col">
            {conv?.olderCursor && (
              <button
                type="button"
                onClick={onLoadOlder}
                disabled={conv.loadingOlder}
                className="cc-day mx-auto mb-4 rounded-full px-4 py-1.5 text-xs font-medium text-[var(--cc-muted)] transition hover:text-[var(--cc-text)] disabled:opacity-60"
              >
                {conv.loadingOlder ? "Loading…" : "Load earlier messages"}
              </button>
            )}

            {(!conv || conv.status === "loading") && <LoadingSkeleton />}

            {conv?.status === "error" && (
              <div className="cc-fade-in mx-auto mt-10 max-w-sm rounded-3xl bg-[var(--cc-panel)] p-6 text-center shadow">
                <div className="text-3xl">🔌</div>
                <p className="mt-2 font-medium">Can't load this chat</p>
                <p className="mt-1 text-sm text-[var(--cc-muted)]">
                  {conv.error}
                </p>
                <Button className="mt-4" onClick={onRetryLoad}>
                  Try again
                </Button>
              </div>
            )}

            {conv?.status === "ready" &&
              rows.length === 0 &&
              pending.length === 0 && (
                <div className="cc-fade-in mx-auto mt-16 text-center">
                  <div className="text-4xl">👋</div>
                  <p className="mt-2 font-medium">Say hello</p>
                  <p className="text-sm text-[var(--cc-muted)]">
                    No messages here yet.
                  </p>
                </div>
              )}

            {rows.map((row) => (
              <RowView
                key={row.key}
                row={row}
                settings={settings}
                label={label}
                highlight={needle}
                read={(m) => readersOf(m, readers, chat.myDeviceId).length > 0}
                onInfo={setInfo}
                onRename={onCustomize}
                show={show}
                byId={byId}
                myId={chat.myDeviceId}
                canReply={chat.canSend && !needsKey}
                onReply={setReplyId}
                onJump={jumpTo}
                flash={flash}
                olderAvailable={Boolean(conv?.olderCursor)}
                onLoadOlder={onLoadOlder}
                onAddKey={() => setKeyOpen(true)}
              />
            ))}

            {pending.map((p) => (
              <PendingBubble
                key={p.localId}
                pending={p}
                settings={settings}
                onRetry={() => onRetrySend(p.localId, p.text, p.replyTo)}
                onDiscard={() => onDiscard(p.localId)}
              />
            ))}
          </div>
        </div>

        {away && (
          <button
            type="button"
            aria-label="Jump to latest"
            onClick={() =>
              scroller.current?.scrollTo({
                top: scroller.current.scrollHeight,
                behavior: "smooth",
              })
            }
            className="cc-fade-in absolute right-4 bottom-4 grid size-10 place-items-center rounded-full bg-[var(--cc-panel)] text-[var(--cc-muted)] shadow-lg ring-1 ring-[var(--cc-border)] transition hover:text-[var(--cc-text)]"
          >
            <ChevronDownIcon />
          </button>
        )}
      </div>

      {conv?.error && conv.status !== "error" && (
        <div
          role="status"
          className="bg-amber-500/15 px-4 py-1.5 text-center text-xs text-amber-700 dark:text-amber-300"
        >
          {conv.fatal ? conv.error : "Connection problem. Retrying…"}
          {conv.fatal && (
            <button
              type="button"
              className="ml-2 underline"
              onClick={onRetryLoad}
            >
              Retry
            </button>
          )}
        </div>
      )}

      <footer className="border-t border-[var(--cc-border)] bg-[var(--cc-panel)] px-3 py-3 sm:px-6">
        {replyTarget && chat.canSend && !needsKey && (
          <div className="cc-fade-in mx-auto mb-2 flex max-w-3xl items-center gap-2 rounded-2xl bg-[var(--cc-panel-2)] px-3 py-2 text-sm">
            <ReplyIcon className="size-4 shrink-0 text-[var(--cc-accent)]" />
            <span className="min-w-0 flex-1 truncate">
              Replying to{" "}
              <b>
                {replyTarget.senderDeviceId === chat.myDeviceId
                  ? "yourself"
                  : label(replyTarget.senderDeviceId)}
              </b>
              : {show(replyTarget).text}
            </span>
            <IconButton
              label="Cancel reply"
              onClick={() => setReplyId(null)}
              className="size-7"
            >
              <CloseIcon className="size-4" />
            </IconButton>
          </div>
        )}
        {needsKey ? (
          <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-3 text-sm text-[var(--cc-muted)]">
            <span>This chat is encrypted. Add the key to read and write.</span>
            <Button onClick={() => setKeyOpen(true)}>Add key</Button>
          </div>
        ) : chat.canSend ? (
          <div className="mx-auto flex max-w-3xl items-end gap-2">
            <div className="relative min-w-0 flex-1">
              <textarea
                ref={textarea}
                value={draft}
                rows={1}
                maxLength={maxChars + 200}
                aria-label="Message"
                placeholder="Write a message"
                onChange={(e) => onDraft(e.target.value)}
                onKeyDown={onKeyDown}
                className="cc-scroll block max-h-40 w-full resize-none rounded-3xl border border-[var(--cc-border)] bg-[var(--cc-panel-2)] px-4 py-2.5 text-[0.9375rem] outline-none transition placeholder:text-[var(--cc-muted)] focus:border-[var(--cc-accent)] focus:bg-[var(--cc-panel)]"
              />
              {draft.length > maxChars - 200 && (
                <span
                  className={`absolute right-4 -top-5 text-xs ${draft.length > maxChars ? "text-rose-500" : "text-[var(--cc-muted)]"}`}
                >
                  {draft.length}/{maxChars}
                </span>
              )}
            </div>
            <button
              type="button"
              aria-label="Send"
              onClick={submit}
              disabled={!draft.trim() || draft.length > maxChars}
              className="grid size-11 shrink-0 place-items-center rounded-full bg-[var(--cc-accent)] text-white shadow transition hover:brightness-110 active:scale-90 disabled:scale-95 disabled:opacity-40"
            >
              <SendIcon />
            </button>
          </div>
        ) : (
          <p className="mx-auto max-w-3xl text-center text-sm text-[var(--cc-muted)]">
            This token can read but not send messages.
          </p>
        )}
      </footer>

      {infoMessage && (
        <Modal title="Message info" onClose={() => setInfo(null)}>
          <blockquote className="rounded-2xl bg-[var(--cc-panel-2)] p-3 text-sm whitespace-pre-wrap">
            {show(infoMessage).text}
          </blockquote>
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="text-[var(--cc-muted)]">From</dt>
              <dd>
                {infoMessage.senderDeviceId === chat.myDeviceId
                  ? "You"
                  : label(infoMessage.senderDeviceId)}
              </dd>
            </div>
            <div>
              <dt className="text-[var(--cc-muted)]">Sent</dt>
              <dd>{formatFull(infoMessage.createdAt, settings.timeFormat)}</dd>
            </div>
            <div>
              <dt className="text-[var(--cc-muted)]">Read by</dt>
              {readersOf(infoMessage, readers, chat.myDeviceId).length === 0 ? (
                <dd>No one yet</dd>
              ) : (
                readersOf(infoMessage, readers, chat.myDeviceId).map((r) => (
                  <dd key={r.deviceId} className="flex justify-between gap-3">
                    <span>{label(r.deviceId)}</span>
                    <span className="text-[var(--cc-muted)]">
                      up to {formatFull(r.lastReadAt, settings.timeFormat)}
                    </span>
                  </dd>
                ))
              )}
            </div>
          </dl>
          <Button
            variant="ghost"
            onClick={() =>
              void navigator.clipboard?.writeText(show(infoMessage).text)
            }
          >
            <CopyIcon className="mr-1.5 inline size-4" />
            Copy text
          </Button>
        </Modal>
      )}
      {membersOpen && (
        <MembersDialog
          api={api}
          token={chat.token}
          channelId={chat.channelId}
          chatName={chat.name}
          onClose={() => setMembersOpen(false)}
        />
      )}
      {keyOpen && (
        <KeyDialog
          channelId={chat.channelId}
          chatName={chat.name}
          onClose={() => setKeyOpen(false)}
        />
      )}
    </section>
  );
}

function RowView({
  row,
  settings,
  label,
  highlight,
  read,
  onInfo,
  onRename,
  show,
  byId,
  myId,
  canReply,
  onReply,
  onJump,
  flash,
  olderAvailable,
  onLoadOlder,
  onAddKey,
}: {
  row: Row;
  settings: ChatSettings;
  label: (id: string) => string;
  highlight: string;
  read: (m: MessageDto) => boolean;
  onInfo: (id: string) => void;
  onRename: () => void;
  show: (m: MessageDto) => ShownText;
  byId: ReadonlyMap<string, MessageDto>;
  myId: string | null;
  canReply: boolean;
  onReply: (id: string) => void;
  onJump: (id: string) => void;
  flash: string | null;
  olderAvailable: boolean;
  onLoadOlder: () => void;
  onAddKey: () => void;
}) {
  if (row.kind === "day") {
    return (
      <div className="my-3 flex justify-center">
        <span className="cc-day rounded-full px-3 py-1 text-xs font-medium text-[var(--cc-muted)]">
          {row.label}
        </span>
      </div>
    );
  }
  const { message, mine, first, last } = row;
  const isRead = mine && settings.showReceipts && read(message);
  const shownText = show(message);
  const original = message.replyTo ? byId.get(message.replyTo) : undefined;
  return (
    <div
      data-mid={message.id}
      className={`${flash === message.id ? "cc-flash " : ""}group flex flex-col ${mine ? "items-end" : "items-start"} ${first ? "mt-3" : "mt-0.5"}`}
    >
      {!mine && first && (
        <button
          type="button"
          onClick={onRename}
          title="Give this device a nickname"
          className="mb-1 ml-3 text-xs font-medium text-[var(--cc-muted)] hover:text-[var(--cc-text)]"
        >
          {label(message.senderDeviceId)}
        </button>
      )}
      <div
        className={`flex max-w-[85%] items-end gap-1 sm:max-w-[75%] ${mine ? "flex-row-reverse" : ""}`}
      >
        <div
          className={`cc-bubble ${mine ? "cc-out" : "cc-in"} ${first ? "cc-first" : ""} ${last ? "cc-last" : ""} px-3.5 py-2`}
        >
          {message.replyTo && (
            <button
              type="button"
              onClick={() =>
                original
                  ? onJump(original.id)
                  : olderAvailable
                    ? onLoadOlder()
                    : undefined
              }
              aria-label={
                original ? "Jump to the original message" : "Original message"
              }
              className="mb-1 block w-full rounded-lg border-l-4 border-current/50 bg-black/10 px-2 py-1 text-left text-xs"
            >
              {original ? (
                <>
                  <b className="block">
                    {original.senderDeviceId === myId
                      ? "You"
                      : label(original.senderDeviceId)}
                  </b>
                  <span className="line-clamp-2">{show(original).text}</span>
                </>
              ) : olderAvailable ? (
                <span className="italic">
                  Earlier message. Tap to load earlier messages.
                </span>
              ) : (
                <span className="italic">Original message removed</span>
              )}
            </button>
          )}
          {shownText.state === "locked" || shownText.state === "wrong" ? (
            <p className="flex items-center gap-1.5 italic opacity-80">
              <LockIcon className="size-4" />
              {shownText.text}
              {shownText.state === "locked" && (
                <button
                  type="button"
                  onClick={onAddKey}
                  className="ml-1 rounded-full bg-black/15 px-2 py-0.5 text-xs font-medium not-italic"
                >
                  Add key
                </button>
              )}
            </p>
          ) : (
            <p className="whitespace-pre-wrap">
              <Linkified text={shownText.text} highlight={highlight} />
            </p>
          )}
          <button
            type="button"
            onClick={() => onInfo(message.id)}
            aria-label={`Message info, sent ${formatClock(message.createdAt, settings.timeFormat)}`}
            className="mt-0.5 -mr-1 ml-auto flex items-center gap-1 text-[0.68rem] leading-none opacity-70 transition hover:opacity-100"
          >
            <time dateTime={message.createdAt}>
              {formatClock(message.createdAt, settings.timeFormat)}
            </time>
            {mine && settings.showReceipts && (
              <Ticks read={isRead} label={isRead ? "Read" : "Sent"} />
            )}
          </button>
        </div>
        {canReply && (
          <IconButton
            label="Reply"
            onClick={() => onReply(message.id)}
            className="size-7 opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100 max-sm:hidden"
          >
            <ReplyIcon className="size-4" />
          </IconButton>
        )}
        <IconButton
          label="Message info"
          onClick={() => onInfo(message.id)}
          className="size-7 opacity-0 transition group-focus-within:opacity-100 group-hover:opacity-100 max-sm:hidden"
        >
          <InfoIcon className="size-4" />
        </IconButton>
      </div>
    </div>
  );
}

function PendingBubble({
  pending,
  settings,
  onRetry,
  onDiscard,
}: {
  pending: Pending;
  settings: ChatSettings;
  onRetry: () => void;
  onDiscard: () => void;
}) {
  const failed = pending.state === "failed";
  return (
    <div className="mt-3 flex flex-col items-end">
      <div
        className={`cc-bubble cc-out cc-first cc-last max-w-[85%] px-3.5 py-2 sm:max-w-[75%] ${failed ? "opacity-70 ring-2 ring-rose-500" : "opacity-80"}`}
      >
        <p className="whitespace-pre-wrap">
          <Linkified text={pending.text} />
        </p>
        <span className="mt-0.5 flex items-center justify-end gap-1 text-[0.68rem] leading-none opacity-80">
          {formatClock(pending.at, settings.timeFormat)}
          {failed ? (
            <AlertIcon className="size-4" />
          ) : (
            <span role="img" aria-label="Sending">
              <ClockIcon className="size-3.5" />
            </span>
          )}
        </span>
      </div>
      {failed && (
        <div className="mt-1 flex items-center gap-2 text-xs text-rose-600">
          <span>{pending.error ?? "Not sent."}</span>
          <button
            type="button"
            className="font-medium underline"
            onClick={onRetry}
          >
            Retry
          </button>
          <button type="button" className="underline" onClick={onDiscard}>
            Discard
          </button>
        </div>
      )}
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-3" role="status" aria-label="Loading messages">
      {[60, 40, 70, 35].map((w, i) => (
        <div
          key={i}
          className={`h-10 animate-pulse rounded-2xl bg-[var(--cc-panel)]/70 ${i % 2 ? "ml-auto" : ""}`}
          style={{ width: `${w}%` }}
        />
      ))}
    </div>
  );
}

/** Saves the loaded messages as a plain text file, using the names you see. */
function exportChat(
  chat: Chat,
  messages: readonly MessageDto[],
  label: (id: string) => string,
  settings: ChatSettings,
  show: (m: MessageDto) => ShownText,
) {
  const lines = messages.map((m) => {
    const who =
      m.senderDeviceId === chat.myDeviceId ? "You" : label(m.senderDeviceId);
    return `[${formatFull(m.createdAt, settings.timeFormat)}] ${who}: ${show(m).text}`;
  });
  const url = URL.createObjectURL(
    new Blob([`${chat.name}\n\n${lines.join("\n")}\n`], {
      type: "text/plain;charset=utf-8",
    }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `${chat.name.replace(/[^\w.-]+/g, "_") || "chat"}.txt`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
