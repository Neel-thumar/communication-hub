import { useCallback, useState } from "react";
import { useSearchParams } from "react-router";
import type { AuditEventDto, AuditEventListResponse } from "../api/client";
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
  tableClasses,
} from "../components/ui";
import { useApi } from "../lib/auth";
import {
  auditActor,
  auditFilters,
  auditSubject,
  describeAuditEvent,
} from "../lib/audit";
import { formatDateTime, formatRelative } from "../lib/format";
import { useResource } from "../lib/useResource";

const pageSize = 50;

export function SecurityPage() {
  const api = useApi();
  const [params, setParams] = useSearchParams();
  const filter =
    auditFilters.find((f) => f.value === params.get("filter")) ??
    auditFilters[0];
  const [older, setOlder] = useState<{
    base: AuditEventListResponse;
    events: AuditEventDto[];
    nextCursor: string | null;
  } | null>(null);
  const [olderBusy, setOlderBusy] = useState(false);
  const [olderError, setOlderError] = useState<string | null>(null);

  const load = useCallback(
    () => api.listAuditEvents({ ...filter.query, limit: pageSize }),
    [api, filter],
  );
  const first = useResource(load);

  // Older pages belong to one snapshot; a refresh starts over from the newest.
  const extra = older && older.base === first.data ? older : null;
  const events = [...(first.data?.events ?? []), ...(extra?.events ?? [])];
  const cursor = extra ? extra.nextCursor : (first.data?.nextCursor ?? null);

  async function loadOlder() {
    if (!first.data || !cursor) return;
    setOlderBusy(true);
    setOlderError(null);
    try {
      const page = await api.listAuditEvents({
        ...filter.query,
        limit: pageSize,
        before: cursor,
      });
      setOlder({
        base: first.data,
        events: [...(extra?.events ?? []), ...page.events],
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
        title="Security"
        description="A record of sign-ins and every change made to devices, credentials and channels. Passwords and tokens are never recorded. Old entries are removed automatically."
        actions={
          <Button
            onClick={first.reload}
            loading={first.loading && events.length > 0}
          >
            <RefreshIcon className="size-4" />
            Refresh
          </Button>
        }
      />

      <Card>
        <div className="border-b border-slate-200 p-4">
          <div className="w-full sm:w-64">
            <Select
              aria-label="Show"
              value={filter.value}
              onChange={(e) =>
                setParams(
                  e.target.value === "all" ? {} : { filter: e.target.value },
                )
              }
            >
              {auditFilters.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {first.error ? (
          <div className="p-5">
            <ErrorBanner
              message={errorMessage(first.error)}
              onRetry={first.reload}
            />
          </div>
        ) : !first.data ? (
          <LoadingRows rows={6} />
        ) : events.length === 0 ? (
          <EmptyState
            title="Nothing recorded"
            description="No matching activity yet."
          />
        ) : (
          <>
            <div className={tableClasses.wrapper}>
              <table className={tableClasses.table}>
                <thead>
                  <tr>
                    <th className={tableClasses.th}>When</th>
                    <th className={tableClasses.th}>Event</th>
                    <th className={tableClasses.th}>By</th>
                    <th className={tableClasses.th}>Details</th>
                    <th className={tableClasses.th}>Address</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {events.map((event) => {
                    const { title, tone } = describeAuditEvent(event);
                    return (
                      <tr key={event.id} className={tableClasses.row}>
                        <td className={`${tableClasses.td} whitespace-nowrap`}>
                          <time
                            dateTime={event.occurredAt}
                            title={formatDateTime(event.occurredAt)}
                          >
                            {formatRelative(event.occurredAt)}
                          </time>
                        </td>
                        <td className={tableClasses.td}>
                          <Badge tone={tone}>{title}</Badge>
                        </td>
                        <td className={tableClasses.td}>{auditActor(event)}</td>
                        <td className={`${tableClasses.td} break-words`}>
                          {auditSubject(event) || "–"}
                        </td>
                        <td
                          className={`${tableClasses.td} font-mono text-xs whitespace-nowrap`}
                        >
                          {event.ip ?? "–"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {(cursor || olderError) && (
              <div className="space-y-3 border-t border-slate-200 p-4 text-center">
                {olderError && <ErrorBanner message={olderError} />}
                {cursor && (
                  <Button onClick={loadOlder} loading={olderBusy}>
                    Load older events
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </Card>
    </>
  );
}
