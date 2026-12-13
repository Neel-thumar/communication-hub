import { PlatformStatsCard } from "../components/PlatformStatsCard";
import { useCallback } from "react";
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
  tableClasses,
} from "../components/ui";
import { useApi } from "../lib/auth";
import { formatBytes, shortId } from "../lib/format";
import { useResource } from "../lib/useResource";

export function OperationsPage() {
  const api = useApi();
  const load = useCallback(() => api.operations(), [api]);
  const { data, error, loading, reload } = useResource(load);
  const connections = data?.live.devices.reduce(
    (total, device) => total + device.connections,
    0,
  );

  return (
    <>
      <PageHeader
        title="Operations"
        description="Live device connections, PostgreSQL storage, and retention. Updates on request only."
        actions={
          <Button onClick={reload} loading={loading}>
            <RefreshIcon className="size-4" />
            Refresh
          </Button>
        }
      />
      {error ? (
        <ErrorBanner message={errorMessage(error)} onRetry={reload} />
      ) : !data ? (
        <Card>
          <LoadingRows />
        </Card>
      ) : (
        <div className="space-y-6">
          <PlatformStatsCard />
          <Card>
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="font-semibold text-slate-900">Live connections</h2>
              {data.liveEnabled && (
                <p className="text-sm text-slate-600">
                  {connections} of {data.live.connectionLimit} connections ·{" "}
                  {data.live.subscriptions} subscriptions on this API instance
                </p>
              )}
            </div>
            {!data.liveEnabled ? (
              <EmptyState
                title="WebSocket delivery is off"
                description="Devices can still publish and read messages over the REST API."
              />
            ) : data.live.devices.length === 0 ? (
              <EmptyState
                title="No devices connected"
                description="Devices appear here when they connect to the live WebSocket endpoint."
              />
            ) : (
              <div className={tableClasses.wrapper}>
                <table
                  className={tableClasses.table}
                  aria-label="Connected devices"
                >
                  <thead>
                    <tr>
                      {["Device", "Connections", "Subscriptions"].map(
                        (label) => (
                          <th
                            scope="col"
                            className={tableClasses.th}
                            key={label}
                          >
                            {label}
                          </th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.live.devices.map((device) => (
                      <tr key={device.id}>
                        <td className={tableClasses.td}>
                          <div className="font-medium">{device.name}</div>
                          <span className="font-mono text-xs text-slate-500">
                            {shortId(device.id)}
                          </span>
                        </td>
                        <td className={tableClasses.td}>
                          {device.connections}
                        </td>
                        <td className={tableClasses.td}>
                          {device.subscriptions}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          <Card>
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="font-semibold text-slate-900">
                Storage and retention
              </h2>
              <p className="text-sm text-slate-600">
                Table and index sizes, not total database usage or your hosting
                quota.
              </p>
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-slate-600">Messages table</dt>
                  <dd className="font-semibold">
                    {formatBytes(data.storage.messagesBytes)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-600">Audit table</dt>
                  <dd className="font-semibold">
                    {formatBytes(data.storage.auditBytes)}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-600">Audit retention</dt>
                  <dd className="font-semibold">
                    {data.storage.auditRetentionDays} days
                  </dd>
                </div>
              </dl>
            </div>
            {data.storage.channels.length === 0 ? (
              <EmptyState
                title="No channels"
                description="Message counts and retention limits appear after you create a channel."
              />
            ) : (
              <div className={tableClasses.wrapper}>
                <table
                  className={tableClasses.table}
                  aria-label="Channel retention"
                >
                  <thead>
                    <tr>
                      {[
                        "Channel",
                        "Status",
                        "Messages retained",
                        "Payload limit",
                      ].map((label) => (
                        <th scope="col" className={tableClasses.th} key={label}>
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.storage.channels.map((channel) => (
                      <tr key={channel.id}>
                        <td className={`${tableClasses.td} font-medium`}>
                          owner: {channel.owner ?? "none"}
                        </td>
                        <td className={tableClasses.td}>
                          <Badge
                            tone={
                              channel.status === "active" ? "green" : "slate"
                            }
                          >
                            {channel.status === "active"
                              ? "Active"
                              : "Disabled"}
                          </Badge>
                        </td>
                        <td className={tableClasses.td}>
                          {channel.retainedMessages} / {channel.retentionCount}
                        </td>
                        <td className={tableClasses.td}>
                          {formatBytes(channel.maxPayloadBytes)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {data.storage.moreChannels && (
              <p className="border-t border-slate-200 px-5 py-3 text-sm text-slate-600">
                Showing the newest 100 channels.
              </p>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
