import { useState, type FormEvent } from "react";
import { ApiError, type AdminAccountDto } from "../api/client";
import { useApi } from "../lib/auth";
import { useToast } from "../lib/toast";
import { ConfirmDialog, errorMessage, Modal } from "./dialogs";
import { OneTimeBox } from "./OneTimeBox";
import { Button, ErrorBanner, Field, TextInput } from "./ui";

/** What a person may own: their own limit, or the platform default. */
export function limitText(
  used: number,
  own: number | null,
  fallback: number,
): string {
  return `${used} / ${own ?? fallback}${own === null ? "" : " (custom)"}`;
}

function LimitsDialog({
  account,
  defaults,
  onClose,
  onDone,
}: {
  account: AdminAccountDto;
  defaults: { maxDevices: number; maxChannels: number };
  onClose: () => void;
  onDone: () => void;
}) {
  const api = useApi();
  const notify = useToast();
  // Empty = the platform default.
  const [devices, setDevices] = useState(account.maxDevices?.toString() ?? "");
  const [channels, setChannels] = useState(
    account.maxChannels?.toString() ?? "",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.updateAccount(account.id, {
        maxDevices: devices.trim() === "" ? null : Number(devices),
        maxChannels: channels.trim() === "" ? null : Number(channels),
      });
      notify("Limits saved.");
      onDone();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Modal
      title={`Limits for ${account.username}`}
      description="Leave a box empty to use the platform default."
      onClose={busy ? () => {} : onClose}
    >
      <form onSubmit={submit} className="space-y-4">
        {error && <ErrorBanner message={error} />}
        <Field
          label="Devices"
          hint={`Default ${defaults.maxDevices}. Using ${account.deviceCount}.`}
        >
          {({ id, describedBy }) => (
            <TextInput
              id={id}
              aria-describedby={describedBy}
              type="number"
              min={0}
              max={10000}
              value={devices}
              placeholder={String(defaults.maxDevices)}
              onChange={(e) => setDevices(e.target.value)}
            />
          )}
        </Field>
        <Field
          label="Channels"
          hint={`Default ${defaults.maxChannels}. Using ${account.channelCount}.`}
        >
          {({ id, describedBy }) => (
            <TextInput
              id={id}
              aria-describedby={describedBy}
              type="number"
              min={0}
              max={10000}
              value={channels}
              placeholder={String(defaults.maxChannels)}
              onChange={(e) => setChannels(e.target.value)}
            />
          )}
        </Field>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={busy}>
            Save limits
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ResetLinkDialog({
  account,
  onClose,
}: {
  account: AdminAccountDto;
  onClose: () => void;
}) {
  const api = useApi();
  const [link, setLink] = useState<string | null>(null);
  const [expires, setExpires] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const made = await api.createResetLink(account.id);
      setLink(`${window.location.origin}/reset#${made.token}`);
      setExpires(made.expiresAt);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={`Reset password for ${account.username}`} onClose={onClose}>
      <div className="space-y-4">
        {error && <ErrorBanner message={error} />}
        {link ? (
          <OneTimeBox
            title="Copy this link now. It is shown only once."
            value={link}
            inputLabel="Password reset link"
            copyLabel="Copy link"
          >
            Send it to {account.username}. It works once and expires on{" "}
            {expires ? new Date(expires).toLocaleString() : "tomorrow"}. Using
            it signs them out everywhere.
          </OneTimeBox>
        ) : (
          <p className="text-sm text-slate-600">
            This makes a one-time link that lets {account.username} choose a new
            password. You never see or set the password yourself.
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{link ? "Done" : "Cancel"}</Button>
          {!link && (
            <Button variant="primary" loading={busy} onClick={create}>
              Create reset link
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}

function DeleteDialog({
  account,
  onClose,
  onDone,
}: {
  account: AdminAccountDto;
  onClose: () => void;
  onDone: () => void;
}) {
  const api = useApi();
  const notify = useToast();
  const [typed, setTyped] = useState("");
  return (
    <ConfirmDialog
      title={`Delete ${account.username}?`}
      confirmLabel="Delete account"
      onClose={onClose}
      onConfirm={async () => {
        if (typed.trim() !== account.username) {
          throw new ApiError(400, "Type the username exactly to confirm.");
        }
        await api.deleteAccount(account.id);
        notify(`Deleted ${account.username}.`);
        onDone();
      }}
      message={
        <div className="space-y-3">
          <p>
            This permanently removes the account, its {account.deviceCount}{" "}
            devices, its {account.channelCount} channels and all their messages.
            It cannot be undone. Messages their devices sent into other people’s
            channels are removed too.
          </p>
          <Field label={`Type ${account.username} to confirm`}>
            {({ id }) => (
              <TextInput
                id={id}
                value={typed}
                autoComplete="off"
                onChange={(e) => setTyped(e.target.value)}
              />
            )}
          </Field>
        </div>
      }
    />
  );
}

type Dialog = "limits" | "reset" | "delete" | "suspend" | null;

/** Row actions for a person's account. Admins are managed from the CLI. */
export function AccountActions({
  account,
  defaults,
  isSelf,
  onChanged,
}: {
  account: AdminAccountDto;
  defaults: { maxDevices: number; maxChannels: number };
  isSelf: boolean;
  onChanged: () => void;
}) {
  const api = useApi();
  const notify = useToast();
  const [dialog, setDialog] = useState<Dialog>(null);
  if (account.role !== "user" || isSelf) {
    return <span className="text-xs text-slate-400">Command line only</span>;
  }
  const suspended = account.status !== "active";
  const close = () => setDialog(null);
  const done = () => {
    close();
    onChanged();
  };
  return (
    <>
      <div className="flex flex-wrap justify-end gap-1.5">
        <Button size="sm" onClick={() => setDialog("limits")}>
          Limits
        </Button>
        <Button size="sm" onClick={() => setDialog("reset")}>
          Reset password
        </Button>
        {suspended ? (
          <Button
            size="sm"
            onClick={async () => {
              await api.updateAccount(account.id, { status: "active" });
              notify(`${account.username} can sign in again.`);
              onChanged();
            }}
          >
            Reactivate
          </Button>
        ) : (
          <Button
            size="sm"
            variant="danger"
            onClick={() => setDialog("suspend")}
          >
            Suspend
          </Button>
        )}
        <Button size="sm" variant="danger" onClick={() => setDialog("delete")}>
          Delete
        </Button>
      </div>
      {dialog === "limits" && (
        <LimitsDialog
          account={account}
          defaults={defaults}
          onClose={close}
          onDone={done}
        />
      )}
      {dialog === "reset" && (
        <ResetLinkDialog account={account} onClose={close} />
      )}
      {dialog === "delete" && (
        <DeleteDialog account={account} onClose={close} onDone={done} />
      )}
      {dialog === "suspend" && (
        <ConfirmDialog
          title={`Suspend ${account.username}?`}
          confirmLabel="Suspend"
          message="They are signed out now, cannot sign in, and their device tokens stop working. Nothing is deleted; you can reactivate them later."
          onClose={close}
          onConfirm={async () => {
            await api.updateAccount(account.id, { status: "disabled" });
            notify(`${account.username} is suspended.`);
            done();
          }}
        />
      )}
    </>
  );
}
