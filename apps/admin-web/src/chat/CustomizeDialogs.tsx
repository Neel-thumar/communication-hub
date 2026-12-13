import { useState } from "react";
import {
  accents,
  avatarEmojis,
  deviceLabel,
  wallpapers,
  type BubbleShape,
  type Chat,
  type ChatSettings,
  type TextSize,
  type ThemeChoice,
  type TimeFormat,
} from "./model";
import {
  Button,
  Field,
  inputClass,
  Modal,
  Segmented,
  Switch,
  TrashIcon,
} from "./ui";

function Swatches({
  value,
  onChange,
  withDefault,
}: {
  value: string;
  onChange: (id: string) => void;
  withDefault?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {withDefault && (
        <button
          type="button"
          aria-pressed={value === ""}
          onClick={() => onChange("")}
          className={`rounded-full px-3 text-xs ${value === "" ? "bg-[var(--cc-hover)] font-medium ring-2 ring-[var(--cc-accent)]" : "bg-[var(--cc-panel-2)]"}`}
        >
          Default
        </button>
      )}
      {accents.map((a) => (
        <button
          key={a.id}
          type="button"
          aria-label={a.label}
          aria-pressed={value === a.id}
          onClick={() => onChange(a.id)}
          className={`size-8 rounded-full transition active:scale-90 ${value === a.id ? "ring-2 ring-offset-2 ring-offset-[var(--cc-panel)]" : ""}`}
          style={{
            background: a.color,
            ["--tw-ring-color" as string]: a.color,
          }}
        />
      ))}
    </div>
  );
}

export function CustomizeChatDialog({
  chat,
  names,
  canRemove,
  onChange,
  onRemove,
  onClose,
}: {
  chat: Chat;
  /** False for chats an admin assigned: hide them instead. */
  canRemove: boolean;
  /** Server-side device names seen in this chat. */
  names: Record<string, string>;
  onChange: (patch: Partial<Chat>) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const deviceIds = [
    ...new Set([
      ...(chat.myDeviceId ? [chat.myDeviceId] : []),
      ...Object.keys(names),
      ...Object.keys(chat.aliases),
    ]),
  ];
  const setAlias = (id: string, value: string) => {
    const aliases = { ...chat.aliases };
    if (value.trim()) aliases[id] = value;
    else delete aliases[id];
    onChange({ aliases });
  };
  return (
    <Modal
      title="Customize chat"
      onClose={onClose}
      footer={<Button onClick={onClose}>Done</Button>}
    >
      <Field
        label="Chat name"
        hint="Only changes how it looks to you. The real chat keeps its name."
      >
        <input
          className={inputClass}
          maxLength={60}
          value={chat.name}
          onChange={(e) => onChange({ name: e.target.value })}
          onBlur={() =>
            !chat.name.trim() && onChange({ name: "Untitled chat" })
          }
        />
      </Field>
      {chat.serverName !== null && chat.name !== chat.serverName && (
        <p className="-mt-3 text-xs text-[var(--cc-muted)]">
          Original name: {chat.serverName}{" "}
          <button
            type="button"
            className="font-medium text-[var(--cc-accent)] underline"
            onClick={() => onChange({ name: chat.serverName! })}
          >
            Reset
          </button>
        </p>
      )}
      <div className="space-y-2">
        <div className="text-sm font-medium">Avatar</div>
        <div className="flex flex-wrap gap-1.5">
          {avatarEmojis.map((emoji) => (
            <button
              key={emoji}
              type="button"
              aria-label={`Avatar ${emoji}`}
              aria-pressed={chat.emoji === emoji}
              onClick={() => onChange({ emoji })}
              className={`grid size-10 place-items-center rounded-xl text-xl transition active:scale-90 ${chat.emoji === emoji ? "bg-[var(--cc-hover)] ring-2 ring-[var(--cc-accent)]" : "bg-[var(--cc-panel-2)] hover:bg-[var(--cc-hover)]"}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-2">
        <div className="text-sm font-medium">Colour</div>
        <Swatches
          value={chat.accent}
          onChange={(accent) => onChange({ accent })}
          withDefault
        />
      </div>
      <div className="space-y-2">
        <div className="text-sm font-medium">Wallpaper</div>
        <div className="grid grid-cols-5 gap-2">
          {wallpapers.map((w) => (
            <button
              key={w.id}
              type="button"
              aria-label={`Wallpaper ${w.label}`}
              aria-pressed={chat.wallpaper === w.id}
              onClick={() => onChange({ wallpaper: w.id })}
              className="space-y-1 text-center text-xs"
            >
              <span
                className={`cc-wall cc-wall-${w.id} block h-14 rounded-xl border border-[var(--cc-border)] ${chat.wallpaper === w.id ? "ring-2 ring-[var(--cc-accent)]" : ""}`}
              />
              {w.label}
            </button>
          ))}
        </div>
      </div>
      <Switch
        label="Pin to top"
        checked={chat.pinned}
        onChange={(pinned) => onChange({ pinned })}
      />
      <Switch
        label="Mute"
        hint="Unread count turns grey."
        checked={chat.muted}
        onChange={(muted) => onChange({ muted })}
      />
      <Switch
        label="Hide from the list"
        hint="You can show hidden chats at the bottom of the list."
        checked={chat.archived}
        onChange={(archived) => onChange({ archived })}
      />
      {deviceIds.length > 0 && (
        <div className="space-y-2">
          <div>
            <div className="text-sm font-medium">People and devices</div>
            <div className="text-xs text-[var(--cc-muted)]">
              Give them nicknames. Only you see these.
            </div>
          </div>
          {deviceIds.map((id) => (
            <label key={id} className="flex items-center gap-3">
              <span className="w-28 shrink-0 truncate text-xs text-[var(--cc-muted)]">
                {id === chat.myDeviceId
                  ? "You"
                  : (names[id] ?? `Device ${id.slice(0, 4)}`)}
              </span>
              <input
                className={inputClass}
                maxLength={40}
                aria-label={`Nickname for ${deviceLabel(id, { aliases: {} }, names)}`}
                placeholder={deviceLabel(id, { aliases: {} }, names)}
                value={chat.aliases[id] ?? ""}
                onChange={(e) => setAlias(id, e.target.value)}
              />
            </label>
          ))}
        </div>
      )}
      {canRemove && (
        <div className="rounded-2xl border border-[var(--cc-border)] p-3">
          {confirm ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex-1 text-sm">
                Remove this chat and its token from this browser?
              </span>
              <Button variant="ghost" onClick={() => setConfirm(false)}>
                Keep
              </Button>
              <Button variant="danger" onClick={onRemove}>
                Remove
              </Button>
            </div>
          ) : (
            <Button variant="danger" onClick={() => setConfirm(true)}>
              <TrashIcon className="mr-1.5 inline size-4" />
              Remove chat from this browser
            </Button>
          )}
        </div>
      )}
    </Modal>
  );
}

export function SettingsDialog({
  settings,
  onChange,
  onForget,
  onClose,
}: {
  settings: ChatSettings;
  onChange: (patch: Partial<ChatSettings>) => void;
  onForget: () => void;
  onClose: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  return (
    <Modal
      title="Appearance & behaviour"
      onClose={onClose}
      footer={<Button onClick={onClose}>Done</Button>}
    >
      <div className="space-y-2">
        <div className="text-sm font-medium">Theme</div>
        <Segmented<ThemeChoice>
          label="Theme"
          value={settings.theme}
          onChange={(theme) => onChange({ theme })}
          options={[
            { value: "system", label: "System" },
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
          ]}
        />
      </div>
      <div className="space-y-2">
        <div className="text-sm font-medium">Default colour</div>
        <Swatches
          value={settings.accent}
          onChange={(accent) => onChange({ accent })}
        />
      </div>
      <div className="space-y-2">
        <div className="text-sm font-medium">Bubble shape</div>
        <Segmented<BubbleShape>
          label="Bubble shape"
          value={settings.bubbleShape}
          onChange={(bubbleShape) => onChange({ bubbleShape })}
          options={[
            { value: "round", label: "Round" },
            { value: "soft", label: "Soft" },
            { value: "sharp", label: "Sharp" },
          ]}
        />
      </div>
      <div className="space-y-2">
        <div className="text-sm font-medium">Text size</div>
        <Segmented<TextSize>
          label="Text size"
          value={settings.textSize}
          onChange={(textSize) => onChange({ textSize })}
          options={[
            { value: "sm", label: "Small" },
            { value: "md", label: "Medium" },
            { value: "lg", label: "Large" },
          ]}
        />
      </div>
      <div className="space-y-2">
        <div className="text-sm font-medium">Clock</div>
        <Segmented<TimeFormat>
          label="Clock"
          value={settings.timeFormat}
          onChange={(timeFormat) => onChange({ timeFormat })}
          options={[
            { value: "auto", label: "Auto" },
            { value: "12", label: "12-hour" },
            { value: "24", label: "24-hour" },
          ]}
        />
      </div>
      <Switch
        label="Enter sends"
        hint="Off: Enter adds a line, Ctrl+Enter sends."
        checked={settings.enterToSend}
        onChange={(enterToSend) => onChange({ enterToSend })}
      />
      <Switch
        label="Read receipts"
        hint="Show ✓✓ when someone else has fetched your message."
        checked={settings.showReceipts}
        onChange={(showReceipts) => onChange({ showReceipts })}
      />
      <Switch
        label="Compact messages"
        checked={settings.compact}
        onChange={(compact) => onChange({ compact })}
      />
      <div className="rounded-2xl border border-[var(--cc-border)] p-3 text-sm">
        <p className="mb-2 text-[var(--cc-muted)]">
          Chats, tokens and these settings live only in this browser.
        </p>
        {confirm ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex-1">Delete everything stored here?</span>
            <Button variant="ghost" onClick={() => setConfirm(false)}>
              Keep
            </Button>
            <Button variant="danger" onClick={onForget}>
              Delete all
            </Button>
          </div>
        ) : (
          <Button variant="danger" onClick={() => setConfirm(true)}>
            Forget all chats and tokens
          </Button>
        )}
      </div>
    </Modal>
  );
}
