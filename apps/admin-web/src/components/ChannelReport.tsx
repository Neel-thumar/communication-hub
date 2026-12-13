import { useState, type FormEvent } from "react";
import type { ChannelDto } from "../api/client";
import { useApi } from "../lib/auth";
import { useToast } from "../lib/toast";
import { errorMessage } from "./dialogs";
import { Button, ErrorBanner } from "./ui";

/** A member tells the admins something is wrong; they see only these words. */
export function ChannelReport({ channel }: { channel: ChannelDto }) {
  const api = useApi();
  const notify = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.reportChannel(channel.id, reason.trim());
      notify("Report sent to the admins.");
      setOpen(false);
      setReason("");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-sm text-slate-500 underline hover:text-slate-800"
      >
        Report this channel
      </button>
    );
  }
  return (
    <form
      onSubmit={submit}
      aria-label="Report this channel"
      className="space-y-3 rounded-lg bg-slate-50 p-4"
    >
      <p className="text-sm text-slate-700">
        Tell the admins what is wrong. They see your words, who owns the channel
        and how big it is, but not its name or any messages.
      </p>
      {error && <ErrorBanner message={error} />}
      <textarea
        aria-label="What is wrong"
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        maxLength={500}
        rows={3}
        required
        className="block w-full rounded-lg border-0 px-3 py-2 text-sm ring-1 ring-slate-300 focus:ring-2 focus:ring-indigo-600"
      />
      <div className="flex justify-end gap-2">
        <Button onClick={() => setOpen(false)}>Cancel</Button>
        <Button
          type="submit"
          variant="primary"
          loading={busy}
          disabled={!reason.trim()}
        >
          Send report
        </Button>
      </div>
    </form>
  );
}
