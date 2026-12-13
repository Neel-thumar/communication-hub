import { useCallback, useState } from "react";
import type { ReportDto } from "../api/client";
import { useApi } from "../lib/auth";
import { formatDateTime } from "../lib/format";
import { useToast } from "../lib/toast";
import { useResource } from "../lib/useResource";
import { errorMessage } from "./dialogs";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  LoadingRows,
} from "./ui";

const tone = { open: "amber", dismissed: "slate", actioned: "green" } as const;

/**
 * Reports from members. Admins see who reported what and size numbers, never
 * the channel's name or any message: that is the privacy rule of this page.
 */
export function ReportsCard() {
  const api = useApi();
  const notify = useToast();
  const load = useCallback(() => api.listReports(), [api]);
  const reports = useResource(load);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function resolve(
    report: ReportDto,
    action: "dismiss" | "disable_channel",
  ) {
    setBusy(report.id);
    setError(null);
    try {
      await api.resolveReport(report.id, action);
      notify(action === "dismiss" ? "Report dismissed." : "Channel disabled.");
      reports.reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card className="mt-6">
      <div className="border-b border-slate-200 px-5 py-4">
        <h2 className="text-sm font-semibold text-slate-900">
          Channel reports
        </h2>
        <p className="text-sm text-slate-500">
          You see the reporter’s words and size numbers only, never the
          channel’s name or messages.
        </p>
      </div>
      {error && (
        <div className="p-5 pb-0">
          <ErrorBanner message={error} />
        </div>
      )}
      {reports.error ? (
        <div className="p-5">
          <ErrorBanner
            message={errorMessage(reports.error)}
            onRetry={reports.reload}
          />
        </div>
      ) : !reports.data ? (
        <LoadingRows rows={2} />
      ) : reports.data.length === 0 ? (
        <EmptyState
          title="No reports"
          description="When a member reports a channel it appears here."
        />
      ) : (
        <ul className="divide-y divide-slate-100">
          {reports.data.map((r) => (
            <li key={r.id} className="space-y-2 px-5 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={tone[r.status]}>{r.status}</Badge>
                <span className="text-sm text-slate-700">
                  Reported by <b>{r.reporterUsername}</b> on{" "}
                  {formatDateTime(r.createdAt)}
                </span>
              </div>
              <blockquote className="rounded-lg bg-slate-50 px-3 py-2 text-sm whitespace-pre-wrap text-slate-800">
                {r.reason}
              </blockquote>
              <p className="text-xs text-slate-500">
                Owner {r.ownerUsername} · {r.memberCount} members ·{" "}
                {r.messageCount} stored messages · channel{" "}
                <code>{r.channelId.slice(0, 8)}</code>
              </p>
              {r.status === "open" && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    loading={busy === r.id}
                    onClick={() => void resolve(r, "dismiss")}
                  >
                    Dismiss
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    loading={busy === r.id}
                    onClick={() => void resolve(r, "disable_channel")}
                  >
                    Disable the channel
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
