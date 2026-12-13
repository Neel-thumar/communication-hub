import { useCallback, useState, type FormEvent } from "react";
import { Link } from "react-router";
import type { ChannelDto } from "../api/client";
import { ChannelDetailModal } from "../components/ChannelDetailModal";
import { errorMessage, Modal } from "../components/dialogs";
import { PlusIcon } from "../components/icons";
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
import { deviceIdsOf } from "../lib/access";
import { formatBytes, formatDate } from "../lib/format";
import { roleLabel } from "../lib/invites";
import { useToast } from "../lib/toast";
import { useResource } from "../lib/useResource";

const channelKinds = [
  {
    value: "chat",
    label: "Chat",
    help: "Short text messages, up to 2,000 characters each.",
  },
  {
    value: "json",
    label: "JSON",
    help: "Structured data from scripts and sensors, up to a size limit you set.",
  },
] as const;

function CreateChannelModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (channel: ChannelDto) => void;
}) {
  const api = useApi();
  const [type, setType] = useState<"chat" | "json">("chat");
  const [name, setName] = useState("");
  const [retention, setRetention] = useState(30);
  const [maxKiB, setMaxKiB] = useState(64);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onCreated(
        await api.createChannel({
          type,
          name,
          retentionCount: retention,
          maxPayloadBytes: type === "json" ? maxKiB * 1024 : 65536,
        }),
      );
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Create a channel"
      description="A channel is a place where devices exchange messages. You then choose which devices may use it."
      onClose={onClose}
      dismissible={!busy}
    >
      <form onSubmit={submit} className="space-y-5">
        {error && <ErrorBanner message={error} />}

        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-slate-700">
            Type
          </legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {channelKinds.map((kind) => (
              <label
                key={kind.value}
                className={`cursor-pointer rounded-lg p-3 ring-1 ${
                  type === kind.value
                    ? "bg-indigo-50 ring-2 ring-indigo-600"
                    : "ring-slate-300 hover:bg-slate-50"
                }`}
              >
                <input
                  type="radio"
                  name="channel-type"
                  value={kind.value}
                  checked={type === kind.value}
                  onChange={() => setType(kind.value)}
                  className="sr-only"
                />
                <span className="block text-sm font-medium text-slate-900">
                  {kind.label}
                </span>
                <span className="mt-0.5 block text-xs text-slate-600">
                  {kind.help}
                </span>
              </label>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            The type can't be changed later.
          </p>
        </fieldset>

        <Field
          label="Name"
          hint="Unique, up to 100 characters. Case doesn't matter."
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

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Messages to keep"
            hint="Only the newest are stored; older ones are deleted automatically."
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
          {type === "json" && (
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
            Create channel
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function ChannelsPage() {
  const notify = useToast();
  const api = useApi();
  const [creating, setCreating] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | ChannelDto["status"]
  >("all");

  const load = useCallback(() => api.listChannels(), [api]);
  const loadDevices = useCallback(() => api.listDevices(), [api]);
  const loadAssignments = useCallback(() => api.listAssignments(), [api]);
  const channels = useResource(load);
  const devices = useResource(loadDevices);
  const assignments = useResource(loadAssignments);

  const reloadAll = () => {
    channels.reload();
    assignments.reload();
  };
  const query = search.trim().toLowerCase();
  const visible = channels.data?.filter(
    (c) =>
      (statusFilter === "all" || c.status === statusFilter) &&
      (!query || c.name.toLowerCase().includes(query)),
  );
  const detail = channels.data?.find((c) => c.id === detailId) ?? null;

  return (
    <>
      <PageHeader
        title="Channels"
        description="Where messages are exchanged. Each channel keeps only its newest messages, so storage stays small and predictable. Open one to edit it or choose which devices can use it."
        actions={
          <Button variant="primary" onClick={() => setCreating(true)}>
            <PlusIcon className="size-4" />
            Create channel
          </Button>
        }
      />

      <Card>
        <div className="flex flex-wrap gap-3 border-b border-slate-200 p-4">
          <div className="w-full sm:w-64">
            <TextInput
              type="search"
              aria-label="Search channels"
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

        {channels.error ? (
          <div className="p-5">
            <ErrorBanner
              message={errorMessage(channels.error)}
              onRetry={channels.reload}
            />
          </div>
        ) : !visible ? (
          <LoadingRows />
        ) : channels.data?.length === 0 ? (
          <EmptyState
            title="No channels yet"
            description="Create a chat or JSON channel, then choose which devices can use it."
            action={
              <Button variant="primary" onClick={() => setCreating(true)}>
                Create channel
              </Button>
            }
          />
        ) : visible.length === 0 ? (
          <EmptyState
            title="No channels match"
            description="Try a different search or status."
          />
        ) : (
          <div className={t.wrapper}>
            <table className={t.table}>
              <thead>
                <tr>
                  <th scope="col" className={t.th}>
                    Channel
                  </th>
                  <th scope="col" className={t.th}>
                    Devices
                  </th>
                  <th scope="col" className={t.th}>
                    Retention
                  </th>
                  <th scope="col" className={`${t.th} text-right`}>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visible.map((channel) => {
                  const active = channel.status === "active";
                  const members = assignments.data
                    ? deviceIdsOf(assignments.data, channel.id).length
                    : null;
                  return (
                    <tr key={channel.id} className={t.row}>
                      <td className={t.td}>
                        <div className="font-medium text-slate-900">
                          {channel.name}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          <Badge
                            tone={channel.type === "chat" ? "sky" : "indigo"}
                          >
                            {channel.type === "chat" ? "Chat" : "JSON"}
                          </Badge>
                          <Badge tone={active ? "green" : "slate"}>
                            {active ? "Active" : "Disabled"}
                          </Badge>
                          <Badge
                            tone={
                              (channel.role ?? "owner") === "owner"
                                ? "indigo"
                                : "amber"
                            }
                          >
                            {roleLabel[channel.role ?? "owner"]}
                          </Badge>
                        </div>
                      </td>
                      <td className={t.td}>
                        {members === null
                          ? "–"
                          : members === 0
                            ? "None"
                            : `${members} ${members === 1 ? "device" : "devices"}`}
                      </td>
                      <td className={t.td}>
                        <div>Newest {channel.retentionCount} messages</div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {channel.type === "json" &&
                            `Up to ${formatBytes(channel.maxPayloadBytes)} each · `}
                          Created {formatDate(channel.createdAt)}
                        </div>
                      </td>
                      <td className={`${t.td} text-right whitespace-nowrap`}>
                        <div className="flex items-center justify-end gap-2">
                          <Link
                            to={`/messages?channel=${channel.id}`}
                            className="inline-flex items-center rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50"
                            aria-label={`View messages in ${channel.name}`}
                          >
                            View messages
                          </Link>
                          <Button
                            size="sm"
                            aria-label={`${(channel.role ?? "owner") === "owner" ? "Manage" : "Members of"} ${channel.name}`}
                            onClick={() => setDetailId(channel.id)}
                          >
                            {(channel.role ?? "owner") === "owner"
                              ? "Manage"
                              : "Members"}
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

      {detail && devices.data && assignments.data && (
        <ChannelDetailModal
          key={detail.id}
          channel={detail}
          devices={devices.data}
          assignments={assignments.data}
          onChanged={reloadAll}
          onClose={() => setDetailId(null)}
        />
      )}
      {creating && (
        <CreateChannelModal
          onClose={() => setCreating(false)}
          onCreated={(channel) => {
            setCreating(false);
            notify(`Created “${channel.name}”.`);
            channels.reload();
          }}
        />
      )}
    </>
  );
}
