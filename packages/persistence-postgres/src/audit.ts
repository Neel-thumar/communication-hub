import type {
  AuditFilter,
  AuditRecord,
  AuditRepository,
} from "@hub/application";
import type { AuditAction, AuditActorType, AuditEvent } from "@hub/domain";
import type { Pool } from "pg";

interface AuditRow {
  seq: string;
  id: string;
  occurred_at: Date;
  action: AuditAction;
  actor_type: AuditActorType;
  actor_id: string | null;
  actor_label: string | null;
  target_type: string | null;
  target_id: string | null;
  target_label: string | null;
  ip: string | null;
  details: Record<string, unknown>;
}

const columns = `seq, id, occurred_at, action, actor_type, actor_id, actor_label,
  target_type, target_id, target_label, ip, details`;

function toEvent(row: AuditRow): AuditEvent {
  return {
    id: row.id,
    cursor: row.seq,
    occurredAt: row.occurred_at,
    action: row.action,
    actorType: row.actor_type,
    actorId: row.actor_id,
    actorLabel: row.actor_label,
    targetType: row.target_type,
    targetId: row.target_id,
    targetLabel: row.target_label,
    ip: row.ip,
    details: row.details,
  };
}

// LIKE treats % and _ specially; actions are plain words, but never trust that.
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export class PostgresAuditRepository implements AuditRepository {
  constructor(private readonly client: Pick<Pool, "query">) {}

  async record(event: AuditRecord): Promise<void> {
    await this.client.query(
      `INSERT INTO public.audit_events
         (action, actor_type, actor_id, actor_label, target_type, target_id,
          target_label, ip, details)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)`,
      [
        event.action,
        event.actorType,
        event.actorId,
        event.actorLabel,
        event.targetType,
        event.targetId,
        event.targetLabel,
        event.ip,
        JSON.stringify(event.details),
      ],
    );
  }

  async list(
    filter: AuditFilter,
    limit: number,
    before?: string,
  ): Promise<AuditEvent[]> {
    const { rows } = await this.client.query<AuditRow>(
      `SELECT ${columns} FROM public.audit_events
       WHERE ($1::text IS NULL OR action = $1)
         AND ($2::text IS NULL OR action LIKE $2 || '%' ESCAPE '\\')
         AND ($3::timestamptz IS NULL OR occurred_at >= $3)
         AND ($4::bigint IS NULL OR seq < $4)
       ORDER BY seq DESC LIMIT $5`,
      [
        filter.action ?? null,
        filter.actionPrefix === undefined
          ? null
          : escapeLike(filter.actionPrefix),
        filter.since ?? null,
        before ?? null,
        limit,
      ],
    );
    return rows.map(toEvent);
  }

  /** What an account's terminals passed on since then, in bytes. */
  async terminalBytesSince(accountId: string, since: Date): Promise<number> {
    const { rows } = await this.client.query<{ bytes: string }>(
      `SELECT COALESCE(sum((details->>'bytes')::bigint), 0) AS bytes
       FROM public.audit_events
       WHERE action = 'terminal.closed' AND occurred_at >= $2
         AND details->>'account' = $1`,
      [accountId, since],
    );
    return Number(rows[0]?.bytes ?? 0);
  }

  async deleteOlderThan(cutoff: Date, batchSize: number): Promise<number> {
    const result = await this.client.query(
      `DELETE FROM public.audit_events WHERE seq IN (
         SELECT seq FROM public.audit_events
         WHERE occurred_at < $1 ORDER BY seq LIMIT $2)`,
      [cutoff, batchSize],
    );
    return result.rowCount ?? 0;
  }
}
