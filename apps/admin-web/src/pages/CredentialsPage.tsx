import { useCallback, useMemo, useState } from "react";
import type { CredentialDto } from "../api/client";
import {
  AccessSummary,
  CredentialStatusBadges,
  ScopeBadges,
  usedText,
} from "../components/CredentialParts";
import { ConfirmDialog, errorMessage } from "../components/dialogs";
import { EditCredentialModal } from "../components/EditCredentialModal";
import { PlusIcon } from "../components/icons";
import { IssueCredentialModal } from "../components/IssueCredentialModal";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingRows,
  PageHeader,
  Select,
  tableClasses as t,
} from "../components/ui";
import { channelIdsOf } from "../lib/access";
import { useApi } from "../lib/auth";
import {
  credentialStatus,
  formatDateTime,
  formatRelative,
  shortId,
  type CredentialStatus,
} from "../lib/format";
import { useToast } from "../lib/toast";
import { useResource } from "../lib/useResource";

const statusFilters: { value: "all" | CredentialStatus; label: string }[] = [
  { value: "all", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "expired", label: "Expired" },
  { value: "revoked", label: "Revoked" },
];

export function CredentialsPage() {
  const api = useApi();
  const notify = useToast();
  const [issuing, setIssuing] = useState(false);
  const [editing, setEditing] = useState<CredentialDto | null>(null);
  const [revoking, setRevoking] = useState<CredentialDto | null>(null);
  const [deviceFilter, setDeviceFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | CredentialStatus>(
    "all",
  );

  const loadCredentials = useCallback(() => api.listCredentials(), [api]);
  const loadDevices = useCallback(() => api.listDevices(), [api]);
  const loadChannels = useCallback(() => api.listChannels(), [api]);
  const credentials = useResource(loadCredentials);
  const devices = useResource(loadDevices);
  const channels = useResource(loadChannels);
  const loadAssignments = useCallback(() => api.listAssignments(), [api]);
  const assignments = useResource(loadAssignments);

  const deviceName = useMemo(
    () => new Map(devices.data?.map((d) => [d.id, d.name])),
    [devices.data],
  );

  const now = new Date();
  const visible = credentials.data?.filter(
    (c) =>
      (!deviceFilter || c.deviceId === deviceFilter) &&
      (statusFilter === "all" || credentialStatus(c, now) === statusFilter),
  );

  return (
    <>
      <PageHeader
        title="Credentials"
        description="Tokens prove which device is talking. Each has limited permissions, reaches the device's assigned channels (or a subset you pick), and expires on its own. Edits and revoking apply on the very next request."
        actions={
          <Button variant="primary" onClick={() => setIssuing(true)}>
            <PlusIcon className="size-4" />
            Issue credential
          </Button>
        }
      />

      <Card>
        <div className="flex flex-wrap gap-3 border-b border-slate-200 p-4">
          <div className="w-full sm:w-56">
            <Select
              aria-label="Filter by device"
              value={deviceFilter}
              onChange={(e) => setDeviceFilter(e.target.value)}
            >
              <option value="">All devices</option>
              {devices.data?.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="w-full sm:w-44">
            <Select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as typeof statusFilter)
              }
            >
              {statusFilters.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {credentials.error ? (
          <div className="p-5">
            <ErrorBanner
              message={errorMessage(credentials.error)}
              onRetry={credentials.reload}
            />
          </div>
        ) : !visible ? (
          <LoadingRows />
        ) : visible.length === 0 ? (
          <EmptyState
            title={
              credentials.data?.length
                ? "No credentials match"
                : "No credentials yet"
            }
            description={
              credentials.data?.length
                ? "Try a different filter."
                : "Issue a credential to let a registered device connect."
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
                    Access
                  </th>
                  <th scope="col" className={t.th}>
                    Status
                  </th>
                  <th scope="col" className={`${t.th} text-right`}>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((credential) => {
                  const status = credentialStatus(credential, now);
                  const name = deviceName.get(credential.deviceId);
                  return (
                    <tr key={credential.id} className={t.row}>
                      <td className={t.td}>
                        <div className="font-medium text-slate-900">
                          {name ?? "Unknown device"}
                        </div>
                        {credential.label && (
                          <div className="text-sm text-slate-700">
                            {credential.label}
                          </div>
                        )}
                        <div className="mt-0.5 text-xs text-slate-500">
                          <span className="font-mono" title={credential.id}>
                            {shortId(credential.id)}…
                          </span>
                          {" · "}
                          {usedText(credential, now)}
                        </div>
                      </td>
                      <td className={t.td}>
                        <ScopeBadges credential={credential} />
                        <div className="mt-1.5 max-w-64 text-xs text-slate-500">
                          <AccessSummary
                            credential={credential}
                            assignedIds={channelIdsOf(
                              assignments.data ?? [],
                              credential.deviceId,
                            )}
                            channels={channels.data ?? []}
                          />
                        </div>
                      </td>
                      <td className={t.td}>
                        <CredentialStatusBadges
                          credential={credential}
                          now={now}
                        />
                        <div
                          className="mt-1 text-xs whitespace-nowrap text-slate-500"
                          title={formatDateTime(
                            credential.revokedAt ?? credential.expiresAt,
                          )}
                        >
                          {status === "revoked" && credential.revokedAt
                            ? `Revoked ${formatRelative(credential.revokedAt, now)}`
                            : status === "expired"
                              ? `Expired ${formatRelative(credential.expiresAt, now)}`
                              : `Expires ${formatRelative(credential.expiresAt, now)}`}
                        </div>
                      </td>
                      <td className={`${t.td} text-right`}>
                        {status === "active" && (
                          <div className="flex justify-end gap-2">
                            <Button
                              size="sm"
                              aria-label={`Edit credential for ${name ?? "device"}`}
                              onClick={() => setEditing(credential)}
                            >
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label={`Revoke credential for ${name ?? "device"}`}
                              onClick={() => setRevoking(credential)}
                            >
                              Revoke
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {issuing && devices.data && (
        <IssueCredentialModal
          devices={devices.data}
          channels={channels.data ?? []}
          assignments={assignments.data ?? []}
          onClose={() => setIssuing(false)}
          onIssued={credentials.reload}
        />
      )}
      {editing && (
        <EditCredentialModal
          credential={editing}
          deviceName={deviceName.get(editing.deviceId) ?? "this device"}
          assignedChannels={(channels.data ?? []).filter((c) =>
            channelIdsOf(assignments.data ?? [], editing.deviceId).includes(
              c.id,
            ),
          )}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            notify("Credential updated.");
            credentials.reload();
          }}
        />
      )}
      {revoking && (
        <ConfirmDialog
          title="Revoke this credential?"
          message={
            <>
              The token for{" "}
              <strong>
                {deviceName.get(revoking.deviceId) ?? "this device"}
              </strong>{" "}
              stops working immediately. The device will need a newly issued
              token to reconnect.
            </>
          }
          confirmLabel="Revoke credential"
          onClose={() => setRevoking(null)}
          onConfirm={async () => {
            await api.revokeCredential(revoking.id);
            setRevoking(null);
            notify("Credential revoked.");
            credentials.reload();
          }}
        />
      )}
    </>
  );
}
