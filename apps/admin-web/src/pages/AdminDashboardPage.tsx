import { useCallback, useState } from "react";
import { Link } from "react-router";
import { errorMessage } from "../components/dialogs";
import { RefreshIcon } from "../components/icons";
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  LoadingRows,
  PageHeader,
} from "../components/ui";
import { useApi } from "../lib/auth";
import { describeAuditAction } from "../lib/audit";
import { useResource } from "../lib/useResource";

type Daily = {
  date: string;
  signups: number;
  messages: number;
  signIns: number;
};

function Tile({
  label,
  value,
  hint,
  to,
}: {
  label: string;
  value: number;
  hint?: string;
  to?: string;
}) {
  const body = (
    <div className="h-full rounded-xl bg-white px-5 py-4 shadow-sm ring-1 ring-slate-200">
      <div className="text-3xl font-semibold tracking-tight text-slate-900">
        {value.toLocaleString()}
      </div>
      <div className="mt-0.5 text-sm font-medium text-slate-700">{label}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  );
  return to ? (
    <Link to={to} className="block transition-shadow hover:shadow-md">
      {body}
    </Link>
  ) : (
    body
  );
}

const series = [
  { key: "messages", label: "Messages" },
  { key: "signIns", label: "Sign-ins" },
  { key: "signups", label: "New accounts" },
] as const;

/** Last 14 days as plain bars: one metric at a time, values on hover and in a table for screen readers. */
function DailyChart({ daily }: { daily: Daily[] }) {
  const [metric, setMetric] =
    useState<(typeof series)[number]["key"]>("messages");
  const max = Math.max(1, ...daily.map((d) => d[metric]));
  const total = daily.reduce((sum, d) => sum + d[metric], 0);
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Last 14 days</h2>
          <p className="text-sm text-slate-500">
            {total.toLocaleString()} in total (UTC days)
          </p>
        </div>
        <div role="group" aria-label="Metric" className="flex gap-1">
          {series.map((s) => (
            <button
              key={s.key}
              type="button"
              aria-pressed={metric === s.key}
              onClick={() => setMetric(s.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                metric === s.key
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 ring-1 ring-slate-300 hover:bg-slate-50"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
      <div className="px-5 pt-5 pb-3">
        <div className="flex h-40 items-end gap-1.5" aria-hidden="true">
          {daily.map((d) => (
            <div
              key={d.date}
              title={`${d.date}: ${d[metric]}`}
              className="flex h-full flex-1 flex-col justify-end"
            >
              <div
                className="min-h-px rounded-t bg-indigo-500"
                style={{ height: `${(d[metric] / max) * 100}%` }}
              />
            </div>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-xs text-slate-500">
          <span>{daily[0]?.date.slice(5)}</span>
          <span>{daily[daily.length - 1]?.date.slice(5)}</span>
        </div>
      </div>
      <table className="sr-only">
        <caption>{series.find((s) => s.key === metric)?.label} per day</caption>
        <tbody>
          {daily.map((d) => (
            <tr key={d.date}>
              <th scope="row">{d.date}</th>
              <td>{d[metric]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/** The admin home: platform-wide numbers only, never anyone's content. */
export function AdminDashboardPage() {
  const api = useApi();
  const load = useCallback(() => api.platformStats(), [api]);
  const { data: s, error, loading, reload } = useResource(load);
  const failedSignIns =
    s?.events24h.find((e) => e.action === "account.login.failed")?.count ?? 0;
  const attention = s
    ? [
        failedSignIns >= 10 && {
          to: "/security?filter=failed",
          text: `${failedSignIns} failed sign-ins today`,
        },
        s.openReports > 0 && {
          to: "/people",
          text: `${s.openReports} open report${s.openReports === 1 ? "" : "s"}`,
        },
        s.accounts.suspended > 0 && {
          to: "/people",
          text: `${s.accounts.suspended} suspended account${s.accounts.suspended === 1 ? "" : "s"}`,
        },
      ].filter((x): x is { to: string; text: string } => Boolean(x))
    : [];

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="The whole platform at a glance. Counts and trends only: no messages, no channel names, no one's devices."
        actions={
          <Button onClick={reload} loading={loading}>
            <RefreshIcon className="size-4" />
            Refresh
          </Button>
        }
      />
      {error ? (
        <ErrorBanner message={errorMessage(error)} onRetry={reload} />
      ) : !s ? (
        <Card>
          <LoadingRows />
        </Card>
      ) : (
        <div className="space-y-6">
          {attention.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-600/20">
              <span className="font-medium">Needs attention:</span>
              {attention.map((a) => (
                <Link
                  key={a.text}
                  to={a.to}
                  className="font-medium underline underline-offset-2"
                >
                  {a.text}
                </Link>
              ))}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Tile
              label="Accounts"
              value={s.accounts.total}
              hint={`${s.accounts.active} active · ${s.accounts.admins} admin`}
              to="/people"
            />
            <Tile
              label="Active this week"
              value={s.accounts.activeLast7Days}
              hint="Signed in during the last 7 days"
            />
            <Tile
              label="New accounts"
              value={s.accounts.signupsLast7Days}
              hint={`this week · ${s.accounts.signupsLast30Days} in 30 days`}
            />
            <Tile
              label="Open invitations"
              value={s.openInvitations}
              hint="Links that can still be used"
              to="/people"
            />
            <Tile
              label="Devices"
              value={s.devices.total}
              hint={`${s.devices.active} active`}
            />
            <Tile
              label="Channels"
              value={s.channels.total}
              hint={`${s.channels.active} active · ${s.channels.encrypted} encrypted`}
            />
            <Tile
              label="Messages today"
              value={s.messagesLast24h}
              hint={`${s.messages.toLocaleString()} stored in total`}
            />
            <Tile
              label="Failed sign-ins"
              value={failedSignIns}
              hint="Last 24 hours"
              to="/security?filter=failed"
            />
          </div>

          <DailyChart daily={s.daily} />

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <div className="border-b border-slate-200 px-5 py-4">
                <h2 className="text-sm font-semibold text-slate-900">
                  Channels by type
                </h2>
              </div>
              <dl className="space-y-3 p-5 text-sm">
                {(
                  [
                    ["Chat", s.channels.chat],
                    ["JSON", s.channels.json],
                    ["Encrypted", s.channels.encrypted],
                  ] as const
                ).map(([label, count]) => (
                  <div key={label}>
                    <div className="flex justify-between">
                      <dt className="text-slate-700">{label}</dt>
                      <dd className="font-medium text-slate-900">{count}</dd>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-slate-100">
                      <div
                        className="h-1.5 rounded-full bg-indigo-500"
                        style={{
                          width: `${s.channels.total ? (count / s.channels.total) * 100 : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </dl>
            </Card>
            <Card>
              <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                <h2 className="text-sm font-semibold text-slate-900">
                  Last 24 hours
                </h2>
                <Link
                  to="/security"
                  className="text-sm font-medium text-indigo-700 hover:underline"
                >
                  Audit trail
                </Link>
              </div>
              {s.events24h.length === 0 ? (
                <p className="p-5 text-sm text-slate-500">No events.</p>
              ) : (
                <ul className="space-y-2 p-5 text-sm">
                  {s.events24h.slice(0, 8).map((e) => {
                    const d = describeAuditAction(e.action);
                    return (
                      <li key={e.action} className="flex justify-between gap-3">
                        <Badge tone={d.tone}>{d.title}</Badge>
                        <span className="font-medium text-slate-900">
                          {e.count}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </>
  );
}
