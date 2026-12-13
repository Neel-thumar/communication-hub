import { useState, type FormEvent } from "react";
import { scopeLabel } from "../lib/format";
import { ChatApiError, type ChatApi } from "./chatApi";
import type { DeviceSession } from "./model";
import { Button, Field, inputClass, Modal } from "./ui";

const dayMs = 86_400_000;

export function AccountDialog({
  api,
  session,
  channelCount,
  onRenamed,
  onRefresh,
  onSignOut,
  onClose,
}: {
  api: ChatApi;
  session: DeviceSession;
  channelCount: number;
  onRenamed: (name: string) => void;
  onRefresh: () => Promise<void>;
  onSignOut: () => void;
  onClose: () => void;
}) {
  const canRename = session.scopes.includes("device:write");
  const [name, setName] = useState(session.deviceName);
  const [busy, setBusy] = useState<"rename" | "refresh" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The clock is read once when the dialog opens; that is precise enough.
  const [openedAt] = useState(() => Date.now());
  const daysLeft = Math.ceil(
    (new Date(session.expiresAt).getTime() - openedAt) / dayMs,
  );

  async function rename(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || name.trim() === session.deviceName) return;
    setBusy("rename");
    setError(null);
    try {
      const device = await api.renameDevice(session.token, name.trim());
      onRenamed(device.name);
      setMessage("Device renamed. Everyone sees the new name.");
    } catch (e) {
      setError(e instanceof ChatApiError ? e.message : "Couldn't rename.");
    }
    setBusy(null);
  }

  async function refresh() {
    setBusy("refresh");
    setError(null);
    try {
      await onRefresh();
      setMessage("Chats are up to date.");
    } catch (e) {
      setError(e instanceof ChatApiError ? e.message : "Couldn't refresh.");
    }
    setBusy(null);
  }

  return (
    <Modal
      title="Your device"
      onClose={onClose}
      footer={
        <>
          <Button variant="danger" onClick={onSignOut}>
            Sign out
          </Button>
          <Button onClick={onClose}>Done</Button>
        </>
      }
    >
      <div className="rounded-2xl bg-[var(--cc-panel-2)] p-4">
        <div className="text-lg font-semibold">{session.deviceName}</div>
        <div className="font-mono text-xs text-[var(--cc-muted)]">
          {session.deviceId}
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {session.scopes.map((scope) => (
            <span
              key={scope}
              className="rounded-full bg-[var(--cc-panel)] px-2.5 py-1 text-xs"
            >
              {scopeLabel(scope)}
            </span>
          ))}
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-2xl border border-[var(--cc-border)] p-3">
          <dt className="text-[var(--cc-muted)]">Chats</dt>
          <dd className="text-xl font-semibold">{channelCount}</dd>
        </div>
        <div className="rounded-2xl border border-[var(--cc-border)] p-3">
          <dt className="text-[var(--cc-muted)]">Token expires</dt>
          <dd
            className={`text-xl font-semibold ${daysLeft <= 14 ? "text-amber-600" : ""}`}
          >
            {daysLeft <= 0 ? "Expired" : `in ${daysLeft} d`}
          </dd>
        </div>
      </dl>
      {daysLeft <= 14 && (
        <p className="text-sm text-amber-700 dark:text-amber-300">
          This token expires soon. Ask an admin to renew it.
        </p>
      )}

      <div className="space-y-2">
        <div className="text-sm font-medium">Chats come from your admin</div>
        <p className="text-sm text-[var(--cc-muted)]">
          New chats appear here by themselves when an admin gives this device
          access. Names, colours and nicknames you set stay on this browser.
        </p>
        <Button variant="ghost" onClick={refresh} disabled={busy !== null}>
          {busy === "refresh" ? "Refreshing…" : "Refresh chats now"}
        </Button>
      </div>

      {canRename ? (
        <form onSubmit={rename} className="space-y-2">
          <Field
            label="Device name"
            hint="Changes the real name everyone sees, and the name you sign in with."
          >
            <input
              className={inputClass}
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Button
            type="submit"
            disabled={
              busy !== null ||
              !name.trim() ||
              name.trim() === session.deviceName
            }
          >
            {busy === "rename" ? "Saving…" : "Rename device"}
          </Button>
        </form>
      ) : (
        <p className="text-sm text-[var(--cc-muted)]">
          This token can't rename the device. An admin can change its name, or
          issue a token with the “Rename own device” permission.
        </p>
      )}

      {message && (
        <p role="status" className="text-sm text-emerald-600">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-rose-600">
          {error}
        </p>
      )}
    </Modal>
  );
}
