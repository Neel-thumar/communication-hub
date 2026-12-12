import { useCallback, useState, type FormEvent } from "react";
import { Link } from "react-router";
import type { ChannelDto } from "../api/client";
import { ConfirmDialog, errorMessage, Modal } from "../components/dialogs";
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
  tableClasses as t,
  TextInput,
} from "../components/ui";
import { useApi } from "../lib/auth";
import { formatBytes, formatDate } from "../lib/format";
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
      description="A channel is a place where devices exchange messages. Devices can only use channels you explicitly allow on their credentials."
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
  const api = useApi();
  const notify = useToast();
  const [creating, setCreating] = useState(false);
  const [disabling, setDisabling] = useState<ChannelDto | null>(null);

  const load = useCallback(() => api.listChannels(), [api]);
  const channels = useResource(load);

  return (
    <>
      <PageHeader
        title="Channels"
        description="Where messages are exchanged. Each channel keeps only its newest messages, so storage stays small and predictable."
        actions={
          <Button variant="primary" onClick={() => setCreating(true)}>
            <PlusIcon className="size-4" />
            Create channel
          </Button>
        }
      />

      <Card>
        {channels.error ? (
          <div className="p-5">
            <ErrorBanner
              message={errorMessage(channels.error)}
              onRetry={channels.reload}
            />
          </div>
        ) : !channels.data ? (
          <LoadingRows />
        ) : channels.data.length === 0 ? (
          <EmptyState
            title="No channels yet"
            description="Create a chat or JSON channel, then allow it on a device credential."
            action={
              <Button variant="primary" onClick={() => setCreating(true)}>
                Create channel
              </Button>
            }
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
                    Retention
                  </th>
                  <th scope="col" className={`${t.th} text-right`}>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {channels.data.map((channel) => {
                  const active = channel.status === "active";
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
                        </div>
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
                            variant="ghost"
                            disabled={!active}
                            aria-label={`Disable ${channel.name}`}
                            onClick={() => setDisabling(channel)}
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
      {disabling && (
        <ConfirmDialog
          title={`Disable “${disabling.name}”?`}
          message="Devices immediately lose access to this channel. Messages already stored stay visible to administrators."
          confirmLabel="Disable channel"
          onClose={() => setDisabling(null)}
          onConfirm={async () => {
            await api.disableChannel(disabling.id);
            setDisabling(null);
            notify(`Disabled “${disabling.name}”.`);
            channels.reload();
          }}
        />
      )}
    </>
  );
}
