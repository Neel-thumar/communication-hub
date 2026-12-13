import { useState, type FormEvent } from "react";
import type {
  AssignmentDto,
  ChannelDto,
  DeviceDto,
  IssueCredentialResponse,
} from "../api/client";
import { channelIdsOf } from "../lib/access";
import { useApi } from "../lib/auth";
import { formatDateTime, scopeInfo } from "../lib/format";
import { CopyButton } from "./CopyButton";
import { errorMessage, Modal } from "./dialogs";
import { Button, ErrorBanner, Field, Select, TextInput } from "./ui";

const lifetimes = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days (default)" },
  { days: 180, label: "180 days" },
  { days: 365, label: "1 year (maximum)" },
];

export function IssueCredentialModal({
  devices,
  channels,
  assignments = [],
  initialDeviceId,
  onClose,
  onIssued,
}: {
  devices: DeviceDto[];
  channels: ChannelDto[];
  /** Which channels each device is assigned; tokens can only narrow these. */
  assignments?: AssignmentDto[];
  initialDeviceId?: string;
  onClose: () => void;
  /** Called once the token has been created, so the page can refresh. */
  onIssued: () => void;
}) {
  const api = useApi();
  const activeDevices = devices.filter((d) => d.status === "active");

  const [deviceId, setDeviceId] = useState(
    initialDeviceId ?? activeDevices[0]?.id ?? "",
  );
  const [scopes, setScopes] = useState<string[]>(["device:read"]);
  const [label, setLabel] = useState("");
  const [restrict, setRestrict] = useState(false);
  const [channelIds, setChannelIds] = useState<string[]>([]);
  const [ttlDays, setTtlDays] = useState(90);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<IssueCredentialResponse | null>(null);
  const [saved, setSaved] = useState(false);

  const assignedIds = channelIdsOf(assignments, deviceId);
  const assignedChannels = channels.filter(
    (c) => c.status === "active" && assignedIds.includes(c.id),
  );
  const usesChannels =
    scopes.includes("channel:read") || scopes.includes("channel:publish");
  const toggle = (list: string[], value: string) =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setIssued(
        await api.issueCredential({
          deviceId,
          scopes,
          allowedChannelIds: restrict ? channelIds : [],
          ttlDays,
          ...(label.trim() && { label: label.trim() }),
        }),
      );
      onIssued();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (issued) {
    const deviceName =
      devices.find((d) => d.id === issued.credential.deviceId)?.name ??
      "the device";
    return (
      <Modal
        title="Copy the new token"
        description={`This is the credential for ${deviceName}.`}
        dismissible={false}
        onClose={onClose}
      >
        <div className="space-y-4">
          <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200">
            <strong className="font-semibold">
              This is the only time it is shown.
            </strong>{" "}
            The hub keeps no copy, so a lost token can't be recovered, only
            replaced. Treat it like a password.
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-sm font-medium text-slate-700">Token</span>
              <CopyButton value={issued.token} label="Copy token" />
            </div>
            <code
              data-testid="issued-token"
              className="block rounded-lg bg-slate-900 p-3 font-mono text-xs break-all text-emerald-300 select-all"
            >
              {issued.token}
            </code>
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-slate-500">Expires</dt>
              <dd className="font-medium text-slate-900">
                {formatDateTime(issued.credential.expiresAt)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Send it as</dt>
              <dd className="font-mono text-xs text-slate-900">
                Authorization: Bearer …
              </dd>
            </div>
          </dl>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={saved}
              onChange={(e) => setSaved(e.target.checked)}
              className="size-4 rounded border-slate-300 text-indigo-600"
            />
            I have copied and stored this token safely
          </label>
          <div className="flex justify-end">
            <Button variant="primary" disabled={!saved} onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      title="Issue a credential"
      description="Create a token that lets one device use the API. You choose exactly what it may do."
      onClose={onClose}
      dismissible={!busy}
      wide
    >
      <form onSubmit={submit} className="space-y-5">
        {error && <ErrorBanner message={error} />}

        <Field
          label="Device"
          hint={
            activeDevices.length === 0
              ? "Register a device first. Only active devices can receive credentials."
              : undefined
          }
        >
          {({ id, describedBy }) => (
            <Select
              id={id}
              aria-describedby={describedBy}
              value={deviceId}
              onChange={(e) => {
                setDeviceId(e.target.value);
                setChannelIds([]);
              }}
              required
              disabled={activeDevices.length === 0}
            >
              {activeDevices.map((device) => (
                <option key={device.id} value={device.id}>
                  {device.name}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <Field
          label="Label (optional)"
          hint="A note for you, e.g. “Kitchen Pi”."
        >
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
          <div className="space-y-2">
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
            Channels it may use
          </legend>
          <label className="flex items-center gap-2 text-sm text-slate-800">
            <input
              type="radio"
              name="issue-access"
              checked={!restrict}
              onChange={() => setRestrict(false)}
            />
            All channels assigned to this device (recommended)
          </label>
          <label className="mt-1 flex items-center gap-2 text-sm text-slate-800">
            <input
              type="radio"
              name="issue-access"
              checked={restrict}
              onChange={() => setRestrict(true)}
            />
            Only specific channels
          </label>
          {restrict &&
            (assignedChannels.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">
                This device has no active channels assigned yet.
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
                      {channel.name}{" "}
                      <span className="text-xs text-slate-500">
                        ({channel.type})
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            ))}
          {restrict && channelIds.length === 0 && (
            <p role="status" className="mt-2 text-xs text-amber-700">
              Pick at least one channel, or use all of the device's channels.
            </p>
          )}
          {usesChannels && !restrict && assignedIds.length === 0 && (
            <p role="status" className="mt-2 text-xs text-amber-700">
              This device has no channels assigned yet, so the token won't be
              able to read or publish anywhere. Assign channels on the Access
              page.
            </p>
          )}
        </fieldset>

        <Field
          label="Lifetime"
          hint="The token stops working after this period."
        >
          {({ id, describedBy }) => (
            <Select
              id={id}
              aria-describedby={describedBy}
              value={ttlDays}
              onChange={(e) => setTtlDays(Number(e.target.value))}
            >
              {lifetimes.map((l) => (
                <option key={l.days} value={l.days}>
                  {l.label}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <div className="flex justify-end gap-2 pt-1">
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            loading={busy}
            disabled={
              scopes.length === 0 ||
              !deviceId ||
              (restrict && channelIds.length === 0)
            }
          >
            Issue credential
          </Button>
        </div>
      </form>
    </Modal>
  );
}
