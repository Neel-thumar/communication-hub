import { useCallback, useState, type FormEvent } from "react";
import type { DeviceDto } from "../api/client";
import { CopyButton } from "../components/CopyButton";
import { ConfirmDialog, errorMessage, Modal } from "../components/dialogs";
import { PlusIcon } from "../components/icons";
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
  tableClasses as t,
  TextInput,
} from "../components/ui";
import { useApi } from "../lib/auth";
import { credentialStatus, formatDate, shortId } from "../lib/format";
import { useToast } from "../lib/toast";
import { useResource } from "../lib/useResource";

type Dialog =
  | { kind: "register" }
  | { kind: "issue"; deviceId?: string }
  | { kind: "disable"; device: DeviceDto };

function RegisterDeviceModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (device: DeviceDto) => void;
}) {
  const api = useApi();
  const [name, setName] = useState("");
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
        <Field
          label="Name"
          hint="Up to 100 characters, for example “Office laptop”."
        >
          {({ id, describedBy }) => (
            <TextInput
              id={id}
              aria-describedby={describedBy}
              value={name}
              onChange={(e) => setName(e.target.value)}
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

  const loadDevices = useCallback(() => api.listDevices(), [api]);
  const loadCredentials = useCallback(() => api.listCredentials(), [api]);
  const loadChannels = useCallback(() => api.listChannels(), [api]);
  const devices = useResource(loadDevices);
  const credentials = useResource(loadCredentials);
  const channels = useResource(loadChannels);

  const reloadAll = () => {
    devices.reload();
    credentials.reload();
  };
  const activeCredentials = (deviceId: string) =>
    credentials.data?.filter(
      (c) => c.deviceId === deviceId && credentialStatus(c) === "active",
    ).length;

  return (
    <>
      <PageHeader
        title="Devices"
        description="The laptops, phones and scripts allowed to connect. Disabling a device stops all of its credentials immediately."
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
        {devices.error ? (
          <div className="p-5">
            <ErrorBanner
              message={errorMessage(devices.error)}
              onRetry={devices.reload}
            />
          </div>
        ) : !devices.data ? (
          <LoadingRows />
        ) : devices.data.length === 0 ? (
          <EmptyState
            title="No devices yet"
            description="Register your first device, then issue it a credential so it can connect."
            action={
              <Button
                variant="primary"
                onClick={() => setDialog({ kind: "register" })}
              >
                Register device
              </Button>
            }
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
                    Credentials
                  </th>
                  <th scope="col" className={`${t.th} text-right`}>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {devices.data.map((device) => {
                  const active = device.status === "active";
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
                        {activeCredentials(device.id) === undefined
                          ? "–"
                          : `${activeCredentials(device.id)} active`}
                      </td>
                      <td className={`${t.td} text-right whitespace-nowrap`}>
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            disabled={!active}
                            aria-label={`Issue credential for ${device.name}`}
                            onClick={() =>
                              setDialog({ kind: "issue", deviceId: device.id })
                            }
                          >
                            Issue credential
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={!active}
                            aria-label={`Disable ${device.name}`}
                            onClick={() =>
                              setDialog({ kind: "disable", device })
                            }
                          >
                            Disable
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

      {dialog?.kind === "register" && (
        <RegisterDeviceModal
          onClose={() => setDialog(null)}
          onCreated={(device) => {
            setDialog(null);
            notify(`Registered “${device.name}”.`);
            devices.reload();
          }}
        />
      )}
      {dialog?.kind === "issue" && devices.data && (
        <IssueCredentialModal
          devices={devices.data}
          channels={channels.data ?? []}
          {...(dialog.deviceId && { initialDeviceId: dialog.deviceId })}
          onClose={() => setDialog(null)}
          onIssued={reloadAll}
        />
      )}
      {dialog?.kind === "disable" && (
        <ConfirmDialog
          title={`Disable “${dialog.device.name}”?`}
          message="Every credential for this device stops working immediately and no new ones can be issued. This can't be undone from the console."
          confirmLabel="Disable device"
          onClose={() => setDialog(null)}
          onConfirm={async () => {
            await api.disableDevice(dialog.device.id);
            setDialog(null);
            notify(`Disabled “${dialog.device.name}”.`);
            reloadAll();
          }}
        />
      )}
    </>
  );
}
