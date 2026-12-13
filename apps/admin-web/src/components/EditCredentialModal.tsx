import { useState, type FormEvent } from "react";
import type {
  ChannelDto,
  CredentialDto,
  UpdateCredentialRequest,
} from "../api/client";
import { useApi } from "../lib/auth";
import { scopeInfo } from "../lib/format";
import { errorMessage, Modal } from "./dialogs";
import { Button, ErrorBanner, Field, Select, TextInput } from "./ui";

const renewals = [
  { days: 0, label: "Keep the current expiry" },
  { days: 7, label: "7 days from now" },
  { days: 30, label: "30 days from now" },
  { days: 90, label: "90 days from now" },
  { days: 180, label: "180 days from now" },
  { days: 365, label: "1 year from now (maximum)" },
];

const same = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((v) => b.includes(v));

export function EditCredentialModal({
  credential,
  deviceName,
  assignedChannels,
  onClose,
  onSaved,
}: {
  credential: CredentialDto;
  deviceName: string;
  /** The device's assigned channels: all a token can be narrowed to. */
  assignedChannels: ChannelDto[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const api = useApi();
  const [label, setLabel] = useState(credential.label ?? "");
  const [scopes, setScopes] = useState<string[]>(credential.scopes);
  const [restrict, setRestrict] = useState(
    credential.allowedChannelIds.length > 0,
  );
  const [channelIds, setChannelIds] = useState<string[]>(
    credential.allowedChannelIds.filter((id) =>
      assignedChannels.some((c) => c.id === id),
    ),
  );
  const [renewDays, setRenewDays] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = (list: string[], value: string) =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  const nextChannelIds = restrict ? channelIds : [];
  const patch: UpdateCredentialRequest = {};
  if (label.trim() !== (credential.label ?? "")) {
    patch.label = label.trim() === "" ? null : label.trim();
  }
  if (!same(scopes, credential.scopes)) patch.scopes = scopes;
  if (!same(nextChannelIds, credential.allowedChannelIds)) {
    patch.allowedChannelIds = nextChannelIds;
  }
  if (renewDays > 0) patch.ttlDays = renewDays;
  const changed = Object.keys(patch).length > 0;
  const invalid = scopes.length === 0 || (restrict && channelIds.length === 0);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.updateCredential(credential.id, patch);
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Edit credential"
      description={`The token itself never changes. This only changes what the token for ${deviceName} may do.`}
      onClose={onClose}
      dismissible={!busy}
      wide
    >
      <form onSubmit={submit} className="space-y-5">
        {error && <ErrorBanner message={error} />}

        <Field label="Label" hint="A note for you, e.g. “Kitchen Pi”.">
          {({ id, describedBy }) => (
            <TextInput
              id={id}
              aria-describedby={describedBy}
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              maxLength={60}
            />
          )}
        </Field>

        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-slate-700">
            Permissions
          </legend>
          <div className="space-y-1">
            {scopeInfo.map((scope) => (
              <label
                key={scope.value}
                className="flex items-start gap-3 rounded-lg p-2 hover:bg-slate-50"
              >
                <input
                  type="checkbox"
                  checked={scopes.includes(scope.value)}
                  onChange={() => setScopes((s) => toggle(s, scope.value))}
                  className="mt-0.5 size-4 rounded border-slate-300 text-indigo-600"
                />
                <span>
                  <span className="block text-sm font-medium text-slate-900">
                    {scope.label}
                  </span>
                  <span className="block text-xs text-slate-500">
                    {scope.help}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-slate-700">
            Channels this token may use
          </legend>
          <label className="flex items-center gap-2 text-sm text-slate-800">
            <input
              type="radio"
              name="credential-access"
              checked={!restrict}
              onChange={() => setRestrict(false)}
            />
            All the device's channels (recommended)
          </label>
          <label className="mt-1 flex items-center gap-2 text-sm text-slate-800">
            <input
              type="radio"
              name="credential-access"
              checked={restrict}
              onChange={() => setRestrict(true)}
            />
            Only some of them
          </label>
          {restrict &&
            (assignedChannels.length === 0 ? (
              <p className="mt-2 text-xs text-amber-700">
                This device has no channels yet. Assign some on the Access page
                first.
              </p>
            ) : (
              <div className="mt-2 grid gap-1 sm:grid-cols-2">
                {assignedChannels.map((channel) => (
                  <label
                    key={channel.id}
                    className="flex items-center gap-3 rounded-lg p-2 hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={channelIds.includes(channel.id)}
                      onChange={() =>
                        setChannelIds((c) => toggle(c, channel.id))
                      }
                      className="size-4 rounded border-slate-300 text-indigo-600"
                    />
                    <span className="text-sm text-slate-900">
                      {channel.name}
                    </span>
                  </label>
                ))}
              </div>
            ))}
          {restrict && channelIds.length === 0 && (
            <p role="status" className="mt-2 text-xs text-amber-700">
              Pick at least one channel, or choose “All the device's channels”.
            </p>
          )}
        </fieldset>

        <Field
          label="Renew lifetime"
          hint="Restarts the countdown from today. The token string stays the same."
        >
          {({ id, describedBy }) => (
            <Select
              id={id}
              aria-describedby={describedBy}
              value={renewDays}
              onChange={(e) => setRenewDays(Number(e.target.value))}
            >
              {renewals.map((r) => (
                <option key={r.days} value={r.days}>
                  {r.label}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <div className="flex justify-end gap-2">
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={busy}
            disabled={!changed || invalid}
          >
            Save changes
          </Button>
        </div>
      </form>
    </Modal>
  );
}
