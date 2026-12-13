import { useState, type FormEvent } from "react";
import type { AssignmentDto, ChannelDto, DeviceDto } from "../api/client";
import { deviceIdsOf } from "../lib/access";
import { useApi } from "../lib/auth";
import { formatDate } from "../lib/format";
import { roleLabel } from "../lib/invites";
import { useToast } from "../lib/toast";
import { useAssign } from "../lib/useAssign";
import { ChannelEncryption } from "./ChannelEncryption";
import { ChannelReport } from "./ChannelReport";
import { ChannelSharing } from "./ChannelSharing";
import { ChipList } from "./ChipList";
import { errorMessage, Modal } from "./dialogs";
import { Badge, Button, ErrorBanner, Field, TextInput } from "./ui";

/** One channel in full: its settings, and which devices may use it. */
export function ChannelDetailModal({
  channel,
  devices,
  assignments,
  onChanged,
  onClose,
}: {
  channel: ChannelDto;
  devices: DeviceDto[];
  assignments: AssignmentDto[];
  onChanged: () => void;
  onClose: () => void;
}) {
  const api = useApi();
  const notify = useToast();
  const { busy: assigning, assign, unassign } = useAssign(onChanged);
  const [name, setName] = useState(channel.name);
  const [retention, setRetention] = useState(channel.retentionCount);
  const [maxKiB, setMaxKiB] = useState(
    Math.max(1, Math.round(channel.maxPayloadBytes / 1024)),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isOwner = (channel.role ?? "owner") === "owner";
  const [tab, setTab] = useState<"details" | "sharing">(
    isOwner ? "details" : "sharing",
  );

  const active = channel.status === "active";
  const memberIds = deviceIdsOf(assignments, channel.id);
  const members = devices.filter((d) => memberIds.includes(d.id));
  const available = devices.filter(
    (d) => !memberIds.includes(d.id) && d.status === "active",
  );

  const patch: Parameters<typeof api.updateChannel>[1] = {};
  if (name.trim() !== channel.name) patch.name = name.trim();
  if (retention !== channel.retentionCount) patch.retentionCount = retention;
  if (channel.type === "json" && maxKiB * 1024 !== channel.maxPayloadBytes) {
    patch.maxPayloadBytes = maxKiB * 1024;
  }
  const changed = Object.keys(patch).length > 0;

  async function save(change: typeof patch, done: string) {
    setSaving(true);
    setError(null);
    try {
      await api.updateChannel(channel.id, change);
      notify(done);
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void save(patch, "Channel updated.");
  }

  return (
    <Modal
      title={channel.name}
      description={
        isOwner
          ? "Edit this channel, choose which devices may use it, and share it."
          : `You are ${channel.role === "readonly" ? "a read-only member" : "a member"} of this channel. Only the owner can edit it.`
      }
      onClose={onClose}
      dismissible={!saving}
      wide
    >
      <div className="space-y-6">
        {error && <ErrorBanner message={error} />}

        <div
          role="tablist"
          aria-label="Channel sections"
          className="flex gap-1 border-b border-slate-200"
        >
          {(
            [
              ["details", "Details and devices"],
              ["sharing", "Sharing and members"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${
                tab === key
                  ? "border-indigo-600 text-indigo-700"
                  : "border-transparent text-slate-600 hover:text-slate-900"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "sharing" && (
          <ChannelEncryption
            channel={channel}
            isOwner={isOwner}
            onChanged={onChanged}
          />
        )}

        {tab === "sharing" && (
          <ChannelSharing
            channel={channel}
            onLeft={() => {
              onChanged();
              onClose();
            }}
          />
        )}

        {tab === "details" && isOwner && (
          <section aria-label="Channel settings">
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <Badge tone={channel.type === "chat" ? "sky" : "indigo"}>
                {channel.type === "chat" ? "Chat" : "JSON"} (fixed)
              </Badge>
              <Badge tone={active ? "green" : "slate"}>
                {active ? "Active" : "Disabled"}
              </Badge>
              <Badge tone="indigo">{roleLabel.owner}</Badge>
              <span>Created {formatDate(channel.createdAt)}</span>
            </div>
            <form onSubmit={submit} className="space-y-4">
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
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Messages to keep"
                  hint="Lowering it deletes the oldest ones on the next publish."
                >
                  {({ id, describedBy }) => (
                    <TextInput
                      id={id}
                      aria-describedby={describedBy}
                      type="number"
                      min={1}
                      max={1000}
                      value={retention}
                      onChange={(e) => setRetention(Number(e.target.value))}
                      required
                    />
                  )}
                </Field>
                {channel.type === "json" && (
                  <Field label="Max message size (KiB)" hint="From 1 to 64.">
                    {({ id, describedBy }) => (
                      <TextInput
                        id={id}
                        aria-describedby={describedBy}
                        type="number"
                        min={1}
                        max={64}
                        value={maxKiB}
                        onChange={(e) => setMaxKiB(Number(e.target.value))}
                        required
                      />
                    )}
                  </Field>
                )}
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <Button
                  disabled={saving}
                  onClick={() =>
                    void save(
                      { status: active ? "disabled" : "active" },
                      active ? "Channel disabled." : "Channel enabled.",
                    )
                  }
                >
                  {active ? "Disable channel" : "Enable channel"}
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  loading={saving}
                  disabled={!changed || !name.trim()}
                >
                  Save changes
                </Button>
              </div>
            </form>
          </section>
        )}

        {tab === "details" && (
          <section aria-label="Members">
            <h3 className="mb-2 text-sm font-semibold text-slate-900">
              Devices that can use it
            </h3>
            <ChipList
              noun="device"
              emptyText="No device can use this channel yet."
              busy={assigning}
              items={members.map((d) => ({
                id: d.id,
                label: d.name,
                dim: d.status !== "active",
              }))}
              options={available.map((d) => ({ id: d.id, label: d.name }))}
              onAdd={(id) => {
                const device = devices.find((d) => d.id === id);
                if (device) void assign(device, channel);
              }}
              onRemove={(id) => {
                const device = devices.find((d) => d.id === id);
                if (device) void unassign(device, channel);
              }}
            />
          </section>
        )}

        {tab === "sharing" && !isOwner && <ChannelReport channel={channel} />}

        <div className="flex justify-end">
          <Button onClick={onClose}>Close</Button>
        </div>
      </div>
    </Modal>
  );
}
