import { useState, type FormEvent } from "react";
import { ChatApiError, type ChatApi } from "./chatApi";
import { parseChannelId } from "./model";
import type { NewChatInput } from "./useChatStore";
import { Button, Field, inputClass, Modal } from "./ui";

export function NewChatDialog({
  api,
  existing,
  onClose,
  onCreate,
}: {
  api: ChatApi;
  existing: { channelId: string; token: string }[];
  onClose: () => void;
  onCreate: (input: NewChatInput) => void;
}) {
  const [token, setToken] = useState("");
  const [chatId, setChatId] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const channelId = parseChannelId(chatId);
    const secret = token.trim();
    if (!secret) return setError("Paste your token.");
    if (!channelId) return setError("That doesn't look like a chat ID.");
    if (existing.some((c) => c.channelId === channelId && c.token === secret)) {
      return setError("You already have this chat with this token.");
    }
    setBusy(true);
    setError(null);
    try {
      // The first fetch proves the token and chat ID work together.
      await api.list(secret, channelId, { limit: 1, peek: true });
      const me = await api.me(secret);
      onCreate({
        channelId,
        token: secret,
        ...(name.trim() && { name }),
        myDeviceId: me?.device.id ?? null,
        myDeviceName: me?.device.name ?? null,
        canSend:
          me === null || me.credential.scopes.includes("channel:publish"),
      });
    } catch (e) {
      setError(
        e instanceof ChatApiError ? e.message : "Couldn't connect. Try again.",
      );
      setBusy(false);
    }
  }

  return (
    <Modal
      title="New chat"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="new-chat" disabled={busy}>
            {busy ? "Connecting…" : "Start chatting"}
          </Button>
        </>
      }
    >
      <form id="new-chat" onSubmit={submit} className="space-y-4">
        <Field label="Token" hint="Stays in this browser. Starts with hubt_.">
          <input
            className={`${inputClass} font-mono`}
            type="password"
            autoComplete="off"
            spellCheck={false}
            autoFocus
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="hubt_…"
          />
        </Field>
        <Field label="Chat ID">
          <input
            className={`${inputClass} font-mono`}
            autoComplete="off"
            spellCheck={false}
            value={chatId}
            onChange={(e) => setChatId(e.target.value)}
            placeholder="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
          />
        </Field>
        <Field
          label="Name (optional)"
          hint="Only you see this. You can change it any time."
        >
          <input
            className={inputClass}
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Home sensors"
          />
        </Field>
        {error && (
          <p
            role="alert"
            className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-600"
          >
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
