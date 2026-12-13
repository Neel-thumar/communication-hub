import { useCallback } from "react";
import { describeAuditAction } from "../lib/audit";
import { useApi } from "../lib/auth";
import { useResource } from "../lib/useResource";
import { errorMessage } from "./dialogs";
import { Card, ErrorBanner, LoadingRows } from "./ui";

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: number;
  hint?: string;
}) {
  return (
    <div className="rounded-lg bg-slate-50 px-4 py-3">
      <div className="text-2xl font-semibold text-slate-900">{value}</div>
      <div className="text-sm text-slate-600">{label}</div>
      {hint && <div className="text-xs text-slate-500">{hint}</div>}
    </div>
  );
}

/** Platform numbers for admins: counts and events only, never content. */
export function PlatformStatsCard() {
  const api = useApi();
  const load = useCallback(() => api.platformStats(), [api]);
  const stats = useResource(load);
  return (
    <Card className="mb-6">
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Platform</h2>
          <p className="text-sm text-slate-500">
            Counts and recent events. No messages, no channel names.
          </p>
        </div>
        <button
          type="button"
          onClick={stats.reload}
          className="text-sm font-medium text-indigo-700 hover:underline"
        >
          Refresh numbers
        </button>
      </div>
      {stats.error ? (
        <div className="p-5">
          <ErrorBanner
            message={errorMessage(stats.error)}
            onRetry={stats.reload}
          />
        </div>
      ) : !stats.data ? (
        <LoadingRows rows={2} />
      ) : (
        <div className="space-y-4 p-5">
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <Stat
              label="Accounts"
              value={stats.data.accounts.total}
              hint={`${stats.data.accounts.suspended} suspended · ${stats.data.accounts.signupsLast7Days} new this week`}
            />
            <Stat
              label="Devices"
              value={stats.data.devices.total}
              hint={`${stats.data.devices.active} active`}
            />
            <Stat
              label="Channels"
              value={stats.data.channels.total}
              hint={`${stats.data.channels.encrypted} encrypted`}
            />
            <Stat label="Stored messages" value={stats.data.messages} />
            <Stat label="Guests" value={stats.data.guests} />
            <Stat label="Open reports" value={stats.data.openReports} />
          </div>
          <div>
            <h3 className="mb-2 text-sm font-semibold text-slate-900">
              Last 24 hours
            </h3>
            {stats.data.events24h.length === 0 ? (
              <p className="text-sm text-slate-500">No events.</p>
            ) : (
              <ul className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                {stats.data.events24h.map((e) => (
                  <li key={e.action} className="flex justify-between gap-3">
                    <span className="text-slate-700">
                      {describeAuditAction(e.action).title}
                    </span>
                    <span className="font-medium text-slate-900">
                      {e.count}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
