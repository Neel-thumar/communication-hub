import { useCallback } from "react";
import { Link } from "react-router";
import { listLimits } from "../api/client";
import { channelIdsOf, deviceIdsOf } from "../lib/access";
import { errorMessage } from "../components/dialogs";
import { RefreshIcon } from "../components/icons";
import {
  Badge,
  Button,
  Card,
  ErrorBanner,
  PageHeader,
  StatusDot,
} from "../components/ui";
import { useApi, useAuth } from "../lib/auth";
import {
  credentialStatus,
  expiresSoon,
  formatDateTime,
  formatRelative,
} from "../lib/format";
import { useResource } from "../lib/useResource";

function count(total: number, limit: number): string {
  return total >= limit ? `${limit}+` : String(total);
}

function Stat({
  label,
  value,
  detail,
  to,
}: {
  label: string;
  value: string;
  detail: string;
  to: string;
}) {
  return (
    <Link
      to={to}
      className="block rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-200 transition-shadow hover:shadow-md"
    >
      <div className="text-sm font-medium text-slate-500">{label}</div>
      <div className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
        {value}
      </div>
      <div className="mt-1 text-sm text-slate-500">{detail}</div>
    </Link>
  );
}

export function OverviewPage() {
  const api = useApi();
  const { state } = useAuth();
  const loadStatus = useCallback(() => api.status(), [api]);
  const loadDevices = useCallback(() => api.listDevices(), [api]);
  const loadChannels = useCallback(() => api.listChannels(), [api]);
  const loadCredentials = useCallback(() => api.listCredentials(), [api]);
  const status = useResource(loadStatus);
  const devices = useResource(loadDevices);
  const channels = useResource(loadChannels);
  const credentials = useResource(loadCredentials);
  const loadAssignments = useCallback(() => api.listAssignments(), [api]);
  const assignments = useResource(loadAssignments);
  const isAdmin =
    state.status === "authenticated" && state.account.role === "admin";
  // The audit log is admin only: other people never trigger the call.
  const loadFailedSignIns = useCallback(
    () =>
      isAdmin
        ? api.listAuditEvents({ action: "account.login.failed", limit: 100 })
        : Promise.resolve({ events: [], nextCursor: null }),
    [api, isAdmin],
  );
  // Best effort: the dashboard stays useful if the audit log can't be read.
  const failedSignIns = useResource(loadFailedSignIns);

  const refresh = () => {
    status.reload();
    devices.reload();
    channels.reload();
    credentials.reload();
    assignments.reload();
    failedSignIns.reload();
  };

  const now = new Date();
  const failed =
    devices.error ?? channels.error ?? credentials.error ?? assignments.error;
  const activeDevices =
    devices.data?.filter((d) => d.status === "active").length ?? 0;
  const activeChannels =
    channels.data?.filter((c) => c.status === "active").length ?? 0;
  const active =
    credentials.data?.filter((c) => credentialStatus(c, now) === "active") ??
    [];
  const expiring = active.filter((c) => expiresSoon(c, now));
  const links = assignments.data ?? [];
  const lonelyDevices =
    devices.data?.filter(
      (d) => d.status === "active" && channelIdsOf(links, d.id).length === 0,
    ) ?? [];
  const lonelyChannels =
    channels.data?.filter(
      (c) => c.status === "active" && deviceIdsOf(links, c.id).length === 0,
    ) ?? [];
  const deviceName = new Map(devices.data?.map((d) => [d.id, d.name]));
  const username =
    state.status === "authenticated" ? state.account.username : "";

  const service = status.data;
  const health = !service
    ? { label: "Checking…", ok: true, detail: "" }
    : !service.live
      ? { label: "Unreachable", ok: false, detail: "The API isn't responding." }
      : !service.ready
        ? {
            label: "Degraded",
            ok: false,
            detail: "The API is up but its database isn't ready.",
          }
        : {
            label: "Healthy",
            ok: true,
            detail: "The API and database are working.",
          };

  const recentFailures =
    failedSignIns.data?.events.filter(
      (e) => now.getTime() - new Date(e.occurredAt).getTime() < 86_400_000,
    ) ?? [];

  const loaded = devices.data && channels.data && credentials.data;
  const setupSteps = [
    {
      done: (devices.data?.length ?? 0) > 0,
      label: "Register a device",
      to: "/devices",
    },
    {
      done: (channels.data?.length ?? 0) > 0,
      label: "Create a channel",
      to: "/channels",
    },
    {
      done: (assignments.data?.length ?? 0) > 0,
      label: "Give a device a channel",
      to: "/access",
    },
    {
      done: (credentials.data?.length ?? 0) > 0,
      label: "Issue a credential",
      to: "/credentials",
    },
  ];

  return (
    <>
      <PageHeader
        title={username ? `Welcome back, ${username}` : "Overview"}
        description="The state of your hub at a glance."
        actions={
          <Button onClick={refresh}>
            <RefreshIcon className="size-4" />
            Refresh
          </Button>
        }
      />

      {failed && (
        <div className="mb-6">
          <ErrorBanner message={errorMessage(failed)} onRetry={refresh} />
        </div>
      )}

      <Card className="mb-6 p-5">
        <div className="flex items-center gap-3">
          <StatusDot ok={health.ok} />
          <h2 className="text-sm font-semibold text-slate-900">
            Service status
          </h2>
          <span
            className={`text-sm font-medium ${health.ok ? "text-emerald-700" : "text-red-700"}`}
          >
            {health.label}
          </span>
        </div>
        {health.detail && (
          <p className="mt-1 ml-5.5 text-sm text-slate-500">{health.detail}</p>
        )}
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Devices"
          value={
            devices.data ? count(devices.data.length, listLimits.devices) : "–"
          }
          detail={`${activeDevices} active`}
          to="/devices"
        />
        <Stat
          label="Channels"
          value={
            channels.data
              ? count(channels.data.length, listLimits.channels)
              : "–"
          }
          detail={`${activeChannels} active`}
          to="/channels"
        />
        <Stat
          label="Active credentials"
          value={
            credentials.data
              ? count(active.length, listLimits.credentials)
              : "–"
          }
          detail="Tokens that currently work"
          to="/credentials"
        />
        <Stat
          label="Expiring soon"
          value={credentials.data ? String(expiring.length) : "–"}
          detail="Within 14 days"
          to="/credentials"
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Stat
          label="Devices without channels"
          value={
            assignments.data && devices.data
              ? String(lonelyDevices.length)
              : "–"
          }
          detail="Active, but can't use any channel yet"
          to="/access"
        />
        <Stat
          label="Channels without devices"
          value={
            assignments.data && channels.data
              ? String(lonelyChannels.length)
              : "–"
          }
          detail="Active, but nobody can use them yet"
          to="/access"
        />
      </div>

      <Card className="mt-6 p-5">
        <h2 className="text-sm font-semibold text-slate-900">Quick links</h2>
        <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
          <li>
            <Link
              to="/access"
              className="font-medium text-indigo-600 hover:underline"
            >
              Access matrix
            </Link>
            <span className="block text-xs text-slate-500">
              Link devices to channels
            </span>
          </li>
          <li>
            <a
              href="/linkwell-chat"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-indigo-600 hover:underline"
            >
              Linkwell Chat (device sign-in)
            </a>
            <span className="block text-xs text-slate-500">
              A device signs in with its name and token
            </span>
          </li>
          <li>
            <a
              href="/linkwell-chat/new"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-indigo-600 hover:underline"
            >
              Linkwell Chat (token + chat ID)
            </a>
            <span className="block text-xs text-slate-500">
              Open to anyone, no sign-in
            </span>
          </li>
        </ul>
      </Card>

      {recentFailures.length > 0 && (
        <Card className="mt-6 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Failed sign-ins
              </h2>
              <p className="text-sm text-slate-500">
                {recentFailures.length >= 100 ? "100+" : recentFailures.length}{" "}
                in the last 24 hours. Most recent{" "}
                {formatRelative(recentFailures[0]?.occurredAt ?? "", now)}.
              </p>
            </div>
            <Link
              to="/security?filter=failed"
              className="text-sm font-medium text-indigo-600 hover:underline"
            >
              Review
            </Link>
          </div>
        </Card>
      )}

      {loaded && setupSteps.some((s) => !s.done) && (
        <Card className="mt-6 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              Get started
            </h2>
            <Link
              to="/start"
              className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-500"
            >
              Guided setup
            </Link>
          </div>
          <ol className="mt-3 space-y-2">
            {setupSteps.map((step, index) => (
              <li key={step.label} className="flex items-center gap-3 text-sm">
                <span
                  className={`flex size-6 items-center justify-center rounded-full text-xs font-semibold ${
                    step.done
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {step.done ? "✓" : index + 1}
                </span>
                {step.done ? (
                  <span className="text-slate-500 line-through">
                    {step.label}
                  </span>
                ) : (
                  <Link
                    to={step.to}
                    className="font-medium text-indigo-600 hover:underline"
                  >
                    {step.label}
                  </Link>
                )}
              </li>
            ))}
          </ol>
        </Card>
      )}

      {expiring.length > 0 && (
        <Card className="mt-6">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Needs attention
            </h2>
            <p className="text-sm text-slate-500">
              These credentials stop working soon. Issue replacements before
              they expire.
            </p>
          </div>
          <ul className="divide-y divide-slate-100">
            {expiring.map((credential) => (
              <li
                key={credential.id}
                className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm"
              >
                <span className="font-medium text-slate-900">
                  {deviceName.get(credential.deviceId) ?? "Unknown device"}
                </span>
                <span className="flex items-center gap-2 text-slate-600">
                  <Badge tone="amber">
                    Expires {formatRelative(credential.expiresAt, now)}
                  </Badge>
                  <span className="hidden text-xs text-slate-500 sm:inline">
                    {formatDateTime(credential.expiresAt)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
