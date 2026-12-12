import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import type { MessageDto, MessageListResponse } from "../api/client";
import { errorMessage } from "../components/dialogs";
import { RefreshIcon } from "../components/icons";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingRows,
  PageHeader,
  Select,
} from "../components/ui";
import { useApi } from "../lib/auth";
import { formatDateTime, formatRelative, shortId } from "../lib/format";
import { useResource } from "../lib/useResource";

const pageSize = 30;
const refreshMs = 5000;

function MessageBody({ message }: { message: MessageDto }) {
  const text =
    typeof message.payload === "object" && message.payload !== null
      ? (message.payload as { text?: unknown }).text
      : undefined;
  if (message.type === "chat.message" && typeof text === "string") {
    return (
      <p className="text-sm break-words whitespace-pre-wrap text-slate-900">
        {text}
      </p>
    );
  }
  return (
    <pre className="max-h-64 overflow-auto rounded-lg bg-slate-900 p-3 font-mono text-xs text-slate-100">
      {JSON.stringify(message.payload, null, 2)}
    </pre>
  );
}

export function MessagesPage() {
  const api = useApi();
  const [params, setParams] = useSearchParams();
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [older, setOlder] = useState<{
    base: MessageListResponse;
    messages: MessageDto[];
    nextCursor: string | null;
  } | null>(null);
  const [olderBusy, setOlderBusy] = useState(false);
  const [olderError, setOlderError] = useState<string | null>(null);

  const loadChannels = useCallback(() => api.listChannels(), [api]);
  const loadDevices = useCallback(() => api.listDevices(), [api]);
  const channels = useResource(loadChannels);
  const devices = useResource(loadDevices);

  const defaultChannel =
    channels.data?.find((c) => c.status === "active") ?? channels.data?.[0];
  const channelId = params.get("channel") ?? defaultChannel?.id ?? "";
  const channel = channels.data?.find((c) => c.id === channelId);

  const loadMessages = useCallback(
    (): Promise<MessageListResponse> =>
      channelId
        ? api.listMessages(channelId, { limit: pageSize })
        : Promise.resolve({ messages: [], nextCursor: null }),
    [api, channelId],
  );
  const first = useResource(loadMessages);
  const { loading, reload } = first;

  useEffect(() => {
    if (!autoRefresh || !channelId || loading) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") reload();
    }, refreshMs);
    return () => clearInterval(timer);
  }, [autoRefresh, channelId, loading, reload]);

  const deviceName = useMemo(
    () => new Map(devices.data?.map((d) => [d.id, d.name])),
    [devices.data],
  );

  // Older pages belong to one snapshot; a refresh starts over from the newest.
  const extra = older && older.base === first.data ? older : null;
  const messages = [
    ...(first.data?.messages ?? []),
    ...(extra?.messages ?? []),
  ];
  const cursor = extra ? extra.nextCursor : (first.data?.nextCursor ?? null);

  async function loadOlder() {
    if (!first.data || !cursor) return;
    setOlderBusy(true);
    setOlderError(null);
    try {
      const page = await api.listMessages(channelId, {
        limit: pageSize,
        before: cursor,
      });
      setOlder({
        base: first.data,
        messages: [...(extra?.messages ?? []), ...page.messages],
        nextCursor: page.nextCursor,
      });
    } catch (err) {
      setOlderError(errorMessage(err));
    } finally {
      setOlderBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Messages"
        description="Recent messages on each channel, newest first. This view is read-only: administrators can read any channel but can't publish as a device."
        actions={
          <>
            <label className="flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm text-slate-700 ring-1 ring-slate-300">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="size-4 rounded border-slate-300 text-indigo-600"
              />
              Auto-refresh (visible tab only)
            </label>
            <Button
              onClick={reload}
              loading={first.loading && messages.length > 0}
              disabled={!channelId}
            >
              <RefreshIcon className="size-4" />
              Refresh
            </Button>
          </>
        }
      />

      {channels.error ? (
        <ErrorBanner
          message={errorMessage(channels.error)}
          onRetry={channels.reload}
        />
      ) : !channels.data ? (
        <Card>
          <LoadingRows />
        </Card>
      ) : channels.data.length === 0 ? (
        <Card>
          <EmptyState
            title="No channels yet"
            description="Messages appear here once a channel exists and a device publishes to it."
          />
        </Card>
      ) : (
        <Card>
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 p-4">
            <div className="w-full sm:w-72">
              <Select
                aria-label="Channel"
                value={channelId}
                onChange={(e) => setParams({ channel: e.target.value })}
              >
                {channels.data.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.type})
                  </option>
                ))}
              </Select>
            </div>
            {channel && (
              <p className="text-sm text-slate-500">
                Keeps the newest {channel.retentionCount} messages
                {channel.status === "disabled" && (
                  <>
                    {" "}
                    · <Badge tone="slate">Disabled</Badge> devices can't use it
                  </>
                )}
              </p>
            )}
          </div>

          {first.error ? (
            <div className="p-5">
              <ErrorBanner
                message={errorMessage(first.error)}
                onRetry={first.reload}
              />
            </div>
          ) : !first.data ? (
            <LoadingRows rows={5} />
          ) : messages.length === 0 ? (
            <EmptyState
              title="No messages"
              description="Nothing has been published to this channel yet, or older messages were removed by retention."
            />
          ) : (
            <>
              <ul className="divide-y divide-slate-100">
                {messages.map((message) => (
                  <li key={message.id} className="px-5 py-4">
                    <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="text-sm font-medium text-slate-900">
                        {deviceName.get(message.senderDeviceId) ??
                          `Device ${shortId(message.senderDeviceId)}…`}
                      </span>
                      <time
                        dateTime={message.createdAt}
                        title={formatDateTime(message.createdAt)}
                        className="text-xs text-slate-500"
                      >
                        {formatRelative(message.createdAt)}
                      </time>
                      <Badge
                        tone={
                          message.type === "chat.message" ? "sky" : "indigo"
                        }
                      >
                        {message.type === "chat.message" ? "Chat" : "JSON"}
                      </Badge>
                    </div>
                    <MessageBody message={message} />
                  </li>
                ))}
              </ul>
              {(cursor || olderError) && (
                <div className="space-y-3 border-t border-slate-200 p-4 text-center">
                  {olderError && <ErrorBanner message={olderError} />}
                  {cursor && (
                    <Button onClick={loadOlder} loading={olderBusy}>
                      Load older messages
                    </Button>
                  )}
                </div>
              )}
            </>
          )}
        </Card>
      )}
    </>
  );
}
