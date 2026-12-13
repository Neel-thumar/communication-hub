import { useCallback, useState, type FormEvent } from "react";
import type { CredentialDto, DeviceDto } from "../api/client";
import { CopyButton } from "../components/CopyButton";
import { ConfirmDialog, errorMessage, Modal } from "../components/dialogs";
import { PlusIcon } from "../components/icons";
import { ConnectDeviceDialog } from "../components/ConnectDeviceDialog";
import { PresetCards } from "../components/PresetCards";
import { devicePresets, type DevicePreset } from "../lib/presets";
import { DeviceDetailModal } from "../components/DeviceDetailModal";
import { EditCredentialModal } from "../components/EditCredentialModal";
import { IssueCredentialModal } from "../components/IssueCredentialModal";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Field,
  LoadingRows,
  PageHeader,
  Select,
  tableClasses as t,
  TextInput,
} from "../components/ui";
import { useApi } from "../lib/auth";
import { channelIdsOf } from "../lib/access";
import { credentialStatus, formatDate, shortId } from "../lib/format";
import { useToast } from "../lib/toast";
import { pairingLink } from "../lib/presets";
import { useResource } from "../lib/useResource";

type Dialog =
  | { kind: "register" }
  | { kind: "connect"; device: DeviceDto }
  | { kind: "issue"; deviceId?: string }
  | { kind: "edit-token"; credential: CredentialDto }
  | { kind: "revoke"; credential: CredentialDto };

function RegisterDeviceModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (device: DeviceDto) => void;
}) {
  const api = useApi();
  const [preset, setPreset] = useState<DevicePreset>(devicePresets[0]!);
  const [name, setName] = useState(devicePresets[0]!.name);
  // Picking a kind suggests a name, unless the person already typed their own.
  const [edited, setEdited] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onCreated(await api.createDevice(name));
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Register a device"
      description="A device is one laptop, phone, script or service that will talk to the hub. It gets its own credentials."
      onClose={onClose}
      dismissible={!busy}
    >
      <form onSubmit={submit} className="space-y-5">
        {error && <ErrorBanner message={error} />}
        <PresetCards
          value={preset.id}
          onChange={(next) => {
            setPreset(next);
            if (!edited) setName(next.name);
          }}
        />
        <Field
          label="Name"
          hint="Up to 100 characters, for example “Office laptop”."
        >
          {({ id, describedBy }) => (
            <TextInput
              id={id}
              aria-describedby={describedBy}
              value={name}
              onChange={(e) => {
                setEdited(true);
                setName(e.target.value);
              }}
              maxLength={100}
              required
              autoFocus
            />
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
            disabled={!name.trim()}
          >
            Register device
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function DevicesPage() {
  const api = useApi();
  const notify = useToast();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | DeviceDto["status"]>(
    "all",
  );

  // One click from a device to its chats: make a short-lived pairing code with
  // chat permissions and open the chat page already signed in as that device.
  async function openChat(device: DeviceDto) {
    // Open the tab inside the click so popup blockers allow it.
    const tab = window.open?.("", "_blank") ?? null;
    try {
      const made = await api.createPairingCode(device.id, {
        scopes: ["device:read", "channel:read", "channel:publish"],
        ttlDays: 30,
      });
      const url = pairingLink(made.code);
      if (tab) tab.location.href = url;
      else window.location.assign(url);
    } catch (err) {
      tab?.close();
      notify(errorMessage(err), "error");
    }
  }

  const loadDevices = useCallback(() => api.listDevices(), [api]);
  const loadCredentials = useCallback(() => api.listCredentials(), [api]);
  const loadChannels = useCallback(() => api.listChannels(), [api]);
  const loadAssignments = useCallback(() => api.listAssignments(), [api]);
  const devices = useResource(loadDevices);
  const credentials = useResource(loadCredentials);
  const channels = useResource(loadChannels);
  const assignments = useResource(loadAssignments);

  const reloadAll = () => {
    devices.reload();
    credentials.reload();
    assignments.reload();
  };
  const activeCredentials = (deviceId: string) =>
    credentials.data?.filter(
      (c) => c.deviceId === deviceId && credentialStatus(c) === "active",
    ).length;
  const channelName = (id: string) =>
    channels.data?.find((c) => c.id === id)?.name ?? `${shortId(id)}…`;

  const query = search.trim().toLowerCase();
  const visible = devices.data?.filter(
    (d) =>
      (statusFilter === "all" || d.status === statusFilter) &&
      (!query || d.name.toLowerCase().includes(query)),
  );
  const detail = devices.data?.find((d) => d.id === detailId) ?? null;
  const assignedTo = (credential: CredentialDto) =>
    channels.data?.filter((c) =>
      channelIdsOf(assignments.data ?? [], credential.deviceId).includes(c.id),
    ) ?? [];

  return (
    <>
      <PageHeader
        title="Devices"
        description="A device is like a user: it is assigned channels and holds tokens that prove who it is. Open a device to rename it, change its channels, or manage its tokens."
        actions={
          <Button
            variant="primary"
            onClick={() => setDialog({ kind: "register" })}
          >
            <PlusIcon className="size-4" />
            Register device
          </Button>
        }
      />

      <Card>
        <div className="flex flex-wrap gap-3 border-b border-slate-200 p-4">
          <div className="w-full sm:w-64">
            <TextInput
              type="search"
              aria-label="Search devices"
              placeholder="Search by name…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="w-full sm:w-44">
            <Select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as typeof statusFilter)
              }
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="disabled">Disabled</option>
            </Select>
          </div>
        </div>

        {devices.error ? (
          <div className="p-5">
            <ErrorBanner
              message={errorMessage(devices.error)}
              onRetry={devices.reload}
            />
          </div>
        ) : !visible ? (
          <LoadingRows />
        ) : devices.data?.length === 0 ? (
          <EmptyState
            title="No devices yet"
            description="Register your first device, give it channels on the Access page, then issue it a token."
            action={
              <Button
                variant="primary"
                onClick={() => setDialog({ kind: "register" })}
              >
                Register device
              </Button>
            }
          />
        ) : visible.length === 0 ? (
          <EmptyState
            title="No devices match"
            description="Try a different search or status."
          />
        ) : (
          <div className={t.wrapper}>
            <table className={t.table}>
              <thead>
                <tr>
                  <th scope="col" className={t.th}>
                    Device
                  </th>
                  <th scope="col" className={t.th}>
                    Status
                  </th>
                  <th scope="col" className={t.th}>
                    Channels
                  </th>
                  <th scope="col" className={t.th}>
                    Tokens
                  </th>
                  <th scope="col" className={`${t.th} text-right`}>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((device) => {
                  const active = device.status === "active";
                  const assigned = channelIdsOf(
                    assignments.data ?? [],
                    device.id,
                  );
                  return (
                    <tr key={device.id} className={t.row}>
                      <td className={t.td}>
                        <div className="font-medium text-slate-900">
                          {device.name}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                          <span className="font-mono" title={device.id}>
                            {shortId(device.id)}…
                          </span>
                          <CopyButton
                            value={device.id}
                            label={`Copy ID of ${device.name}`}
                            iconOnly
                          />
                          <span aria-hidden="true">·</span>
                          <span className="whitespace-nowrap">
                            Registered {formatDate(device.createdAt)}
                          </span>
                        </div>
                      </td>
                      <td className={t.td}>
                        <Badge tone={active ? "green" : "slate"}>
                          {active ? "Active" : "Disabled"}
                        </Badge>
                      </td>
                      <td className={t.td}>
                        {!assignments.data ? (
                          "–"
                        ) : assigned.length === 0 ? (
                          <span className="text-slate-500">None</span>
                        ) : (
                          <span title={assigned.map(channelName).join(", ")}>
                            {assigned.slice(0, 2).map(channelName).join(", ")}
                            {assigned.length > 2 &&
                              ` +${assigned.length - 2} more`}
                          </span>
                        )}
                      </td>
                      <td className={t.td}>
                        {activeCredentials(device.id) === undefined
                          ? "–"
                          : `${activeCredentials(device.id)} active`}
                      </td>
                      <td className={`${t.td} text-right whitespace-nowrap`}>
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            aria-label={`Manage ${device.name}`}
                            onClick={() => setDetailId(device.id)}
                          >
                            Manage
                          </Button>
                          <Button
                            size="sm"
                            disabled={!active}
                            aria-label={`Open chat for ${device.name}`}
                            onClick={() => void openChat(device)}
                          >
                            Open chat
                          </Button>
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={!active}
                            aria-label={`Connect ${device.name}`}
                            onClick={() =>
                              setDialog({ kind: "connect", device })
                            }
                          >
                            Connect
                          </Button>
                          <Button
                            size="sm"
                            disabled={!active}
                            aria-label={`Issue credential for ${device.name}`}
                            onClick={() =>
                              setDialog({ kind: "issue", deviceId: device.id })
                            }
                          >
                            Issue token
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {detail && channels.data && assignments.data && credentials.data && (
        <DeviceDetailModal
          device={detail}
          channels={channels.data}
          assignments={assignments.data}
          credentials={credentials.data}
          onChanged={reloadAll}
          onClose={() => setDetailId(null)}
          onIssue={() => setDialog({ kind: "issue", deviceId: detail.id })}
          onEditCredential={(credential) =>
            setDialog({ kind: "edit-token", credential })
          }
          onRevokeCredential={(credential) =>
            setDialog({ kind: "revoke", credential })
          }
        />
      )}
      {dialog?.kind === "register" && (
        <RegisterDeviceModal
          onClose={() => setDialog(null)}
          onCreated={(device) => {
            // Straight on to connecting it: that is what people do next.
            setDialog({ kind: "connect", device });
            notify(`Registered “${device.name}”.`);
            devices.reload();
          }}
        />
      )}
      {dialog?.kind === "connect" && (
        <ConnectDeviceDialog
          device={dialog.device}
          onClose={() => setDialog(null)}
          onAdvanced={() =>
            setDialog({ kind: "issue", deviceId: dialog.device.id })
          }
        />
      )}
      {dialog?.kind === "issue" && devices.data && (
        <IssueCredentialModal
          devices={devices.data}
          channels={channels.data ?? []}
          assignments={assignments.data ?? []}
          {...(dialog.deviceId && { initialDeviceId: dialog.deviceId })}
          onClose={() => setDialog(null)}
          onIssued={reloadAll}
        />
      )}
      {dialog?.kind === "edit-token" && (
        <EditCredentialModal
          credential={dialog.credential}
          deviceName={
            devices.data?.find((d) => d.id === dialog.credential.deviceId)
              ?.name ?? "this device"
          }
          assignedChannels={assignedTo(dialog.credential)}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            notify("Token updated.");
            reloadAll();
          }}
        />
      )}
      {dialog?.kind === "revoke" && (
        <ConfirmDialog
          title="Revoke this token?"
          message="It stops working immediately. The device will need a newly issued token to sign in again."
          confirmLabel="Revoke token"
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            await api.revokeCredential(dialog.credential.id);
            setDialog(null);
            notify("Token revoked.");
            reloadAll();
          }}
        />
      )}
    </>
  );
}
