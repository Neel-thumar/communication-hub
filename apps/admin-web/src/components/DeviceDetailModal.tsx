import { useState, type FormEvent } from "react";
import type {
  AssignmentDto,
  ChannelDto,
  CredentialDto,
  DeviceDto,
} from "../api/client";
import { channelIdsOf } from "../lib/access";
import { useApi } from "../lib/auth";
import { formatDate, formatDateTime, shortId } from "../lib/format";
import { useToast } from "../lib/toast";
import { useAssign } from "../lib/useAssign";
import { ChipList } from "./ChipList";
import {
  AccessSummary,
  CredentialStatusBadges,
  ScopeBadges,
  usedText,
} from "./CredentialParts";
import { errorMessage, Modal } from "./dialogs";
import { Badge, Button, ErrorBanner, Field, TextInput } from "./ui";
import { credentialStatus } from "../lib/format";

/**
 * One device in full: its name and status, the channels it is assigned, and
 * the tokens that prove who it is.
 */
export function DeviceDetailModal({
  device,
  channels,
  assignments,
  credentials,
  onChanged,
  onClose,
  onIssue,
  onEditCredential,
  onRevokeCredential,
}: {
  device: DeviceDto;
  channels: ChannelDto[];
  assignments: AssignmentDto[];
  credentials: CredentialDto[];
  onChanged: () => void;
  onClose: () => void;
  onIssue: () => void;
  onEditCredential: (credential: CredentialDto) => void;
  onRevokeCredential: (credential: CredentialDto) => void;
}) {
  const api = useApi();
  const notify = useToast();
  const { busy: assigning, assign, unassign } = useAssign(onChanged);
  const [name, setName] = useState(device.name);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const now = new Date();

  const active = device.status === "active";
  const assignedIds = channelIdsOf(assignments, device.id);
  const assigned = channels.filter((c) => assignedIds.includes(c.id));
  const available = channels.filter(
    (c) => !assignedIds.includes(c.id) && c.status === "active",
  );
  const tokens = credentials.filter((c) => c.deviceId === device.id);

  async function save(change: { name?: string; status?: DeviceDto["status"] }) {
    setSaving(true);
    setError(null);
    try {
      await api.updateDevice(device.id, change);
      notify(
        change.status
          ? `${change.status === "active" ? "Enabled" : "Disabled"} “${device.name}”.`
          : "Device renamed.",
      );
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  function rename(event: FormEvent) {
    event.preventDefault();
    void save({ name });
  }

  return (
    <Modal
      title={device.name}
      description="A device is like a user: it is assigned channels, and holds tokens that prove who it is."
      onClose={onClose}
      dismissible={!saving}
      wide
    >
      <div className="space-y-6">
        {error && <ErrorBanner message={error} />}

        <section aria-label="Device settings">
          <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <Badge tone={active ? "green" : "slate"}>
              {active ? "Active" : "Disabled"}
            </Badge>
            <span className="font-mono" title={device.id}>
              {shortId(device.id)}…
            </span>
            <span>Registered {formatDate(device.createdAt)}</span>
          </div>
          <form onSubmit={rename} className="flex flex-wrap items-end gap-2">
            <div className="min-w-48 flex-1">
              <Field label="Name">
                {({ id }) => (
                  <TextInput
                    id={id}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={100}
                    required
                  />
                )}
              </Field>
            </div>
            <Button
              type="submit"
              variant="primary"
              loading={saving}
              disabled={!name.trim() || name.trim() === device.name}
            >
              Save name
            </Button>
            <Button
              disabled={saving}
              onClick={() =>
                void save({ status: active ? "disabled" : "active" })
              }
            >
              {active ? "Disable device" : "Enable device"}
            </Button>
          </form>
          {active && (
            <p className="mt-2 text-xs text-slate-500">
              Disabling stops every token of this device at once; enabling
              brings them back.
            </p>
          )}
        </section>

        <section aria-label="Assigned channels">
          <h3 className="mb-2 text-sm font-semibold text-slate-900">
            Channels it can use
          </h3>
          <ChipList
            noun="channel"
            emptyText="No channels yet. Without one, this device's tokens can't read or publish anything."
            busy={assigning}
            items={assigned.map((c) => ({
              id: c.id,
              label: c.name,
              dim: c.status !== "active",
            }))}
            options={available.map((c) => ({ id: c.id, label: c.name }))}
            onAdd={(id) => {
              const channel = channels.find((c) => c.id === id);
              if (channel) void assign(device, channel);
            }}
            onRemove={(id) => {
              const channel = channels.find((c) => c.id === id);
              if (channel) void unassign(device, channel);
            }}
          />
        </section>

        <section aria-label="Tokens">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Tokens</h3>
            <Button size="sm" disabled={!active} onClick={onIssue}>
              Issue token
            </Button>
          </div>
          {tokens.length === 0 ? (
            <p className="text-sm text-slate-500">
              No tokens yet. Issue one so this device can sign in.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 rounded-lg ring-1 ring-slate-200">
              {tokens.map((token) => {
                const live = credentialStatus(token, now) === "active";
                return (
                  <li key={token.id} className="space-y-1.5 p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-slate-900">
                        {token.label ?? "Unlabelled token"}{" "}
                        <span className="font-mono text-xs font-normal text-slate-500">
                          {shortId(token.id)}…
                        </span>
                      </span>
                      <CredentialStatusBadges credential={token} now={now} />
                    </div>
                    <ScopeBadges credential={token} />
                    <div className="text-xs text-slate-500">
                      <AccessSummary
                        credential={token}
                        assignedIds={assignedIds}
                        channels={channels}
                      />
                      {" · "}
                      {usedText(token, now)}
                      {" · "}
                      <span title={formatDateTime(token.expiresAt)}>
                        Expires {formatDate(token.expiresAt)}
                      </span>
                    </div>
                    {live && (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          aria-label={`Edit token ${token.label ?? shortId(token.id)}`}
                          onClick={() => onEditCredential(token)}
                        >
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Revoke token ${token.label ?? shortId(token.id)}`}
                          onClick={() => onRevokeCredential(token)}
                        >
                          Revoke
                        </Button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="flex justify-end">
          <Button onClick={onClose}>Close</Button>
        </div>
      </div>
    </Modal>
  );
}
