import type { AuditAction, AuditActorType, AuditEvent } from "@hub/domain";
import { auditActions } from "@hub/domain";
import { InputError } from "./errors.js";

export interface NewAuditEvent {
  readonly action: AuditAction;
  readonly actorType: AuditActorType;
  readonly actorId?: string | null;
  readonly actorLabel?: string | null;
  readonly targetType?: string | null;
  readonly targetId?: string | null;
  readonly targetLabel?: string | null;
  readonly ip?: string | null;
  readonly details?: Record<string, unknown>;
}

export interface AuditFilter {
  readonly action?: AuditAction;
  /** Matches every action that starts with this, e.g. "admin.login". */
  readonly actionPrefix?: string;
  readonly since?: Date;
}

/** What is actually stored: every field present, details already sanitized. */
export interface AuditRecord {
  readonly action: AuditAction;
  readonly actorType: AuditActorType;
  readonly actorId: string | null;
  readonly actorLabel: string | null;
  readonly targetType: string | null;
  readonly targetId: string | null;
  readonly targetLabel: string | null;
  readonly ip: string | null;
  readonly details: Record<string, unknown>;
}

export interface AuditRepository {
  record(event: AuditRecord): Promise<void>;
  /** Newest first; `before` is a cursor from an earlier result. */
  list(
    filter: AuditFilter,
    limit: number,
    before?: string,
  ): Promise<AuditEvent[]>;
  /** Deletes at most `batchSize` events older than `cutoff`; returns how many. */
  deleteOlderThan(cutoff: Date, batchSize: number): Promise<number>;
}

export interface AuditPage {
  readonly events: AuditEvent[];
  readonly nextCursor: string | null;
}

export const defaultAuditLimit = 50;
export const maxAuditLimit = 200;
export const defaultAuditRetentionDays = 90;

const cursorPattern = /^[0-9]{1,18}$/;
const maxDetailsBytes = 2048;
const maxStringLength = 200;
const maxLabelLength = 100;
// Audit records are read by humans and exported; they must never carry secrets
// even if a caller passes one by mistake.
const secretKey =
  /token|secret|password|verifier|authorization|cookie|pepper|csrf|key/i;

function clip(value: string, length: number): string {
  return Array.from(value).slice(0, length).join("");
}

function clean(value: unknown, depth: number): unknown {
  if (typeof value === "string") return clip(value, maxStringLength);
  if (
    typeof value === "number" ||
    typeof value === "boolean" ||
    value === null
  ) {
    return value;
  }
  // Containers are allowed one level deep; anything nested further is dropped.
  if (depth >= 1) return undefined;
  if (Array.isArray(value)) {
    return value
      .slice(0, 20)
      .map((v) => clean(v, depth + 1))
      .filter((v) => v !== undefined);
  }
  if (typeof value === "object") {
    return sanitizeDetails(value as Record<string, unknown>, depth + 1);
  }
  return undefined;
}

/** Drops secret-looking keys, clips long text, and bounds the overall size. */
export function sanitizeDetails(
  details: Record<string, unknown> | undefined,
  depth = 0,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(details ?? {}).slice(0, 20)) {
    if (secretKey.test(key)) continue;
    const cleaned = clean(value, depth);
    if (cleaned !== undefined) result[clip(key, 40)] = cleaned;
  }
  if (
    depth === 0 &&
    new TextEncoder().encode(JSON.stringify(result)).length > maxDetailsBytes
  ) {
    return { truncated: true };
  }
  return result;
}

export interface AuditLogger {
  warn(details: object, message: string): void;
}

export class AuditService {
  constructor(
    private readonly repository: AuditRepository,
    private readonly logger?: AuditLogger,
    private readonly now: () => Date = () => new Date(),
  ) {}

  /**
   * Records an event. Never throws: losing an audit row must not undo or block
   * the action that was already carried out, so failures are only logged.
   */
  async record(event: NewAuditEvent): Promise<void> {
    try {
      if (!auditActions.includes(event.action)) {
        throw new Error(`Unknown audit action ${event.action}`);
      }
      const label = (value: string | null | undefined) =>
        value ? clip(value, maxLabelLength) : null;
      await this.repository.record({
        action: event.action,
        actorType: event.actorType,
        actorId: event.actorId ?? null,
        actorLabel: label(event.actorLabel),
        targetType: event.targetType ?? null,
        targetId: event.targetId ?? null,
        targetLabel: label(event.targetLabel),
        ip: event.ip ? clip(event.ip, 64) : null,
        details: sanitizeDetails(event.details),
      });
    } catch (err) {
      this.logger?.warn(
        { err, action: event.action },
        "Audit event was not recorded",
      );
    }
  }

  async list(
    options: { filter?: AuditFilter; limit?: number; before?: string } = {},
  ): Promise<AuditPage> {
    const limit = options.limit ?? defaultAuditLimit;
    if (!Number.isInteger(limit) || limit < 1 || limit > maxAuditLimit) {
      throw new InputError(`Limit must be 1 to ${maxAuditLimit}.`);
    }
    const { before } = options;
    if (before !== undefined && !cursorPattern.test(before)) {
      throw new InputError("Cursor is not valid.");
    }
    const filter = options.filter ?? {};
    if (filter.action !== undefined && !auditActions.includes(filter.action)) {
      throw new InputError("Unknown action.");
    }
    const rows = await this.repository.list(filter, limit + 1, before);
    const events = rows.slice(0, limit);
    const last = events.at(-1);
    return {
      events,
      nextCursor: rows.length > limit && last ? last.cursor : null,
    };
  }

  /** Removes events past the retention period; safe to run repeatedly. */
  async purge(retentionDays = defaultAuditRetentionDays): Promise<number> {
    if (!Number.isInteger(retentionDays) || retentionDays < 1) {
      throw new InputError("Retention must be at least 1 day.");
    }
    const cutoff = new Date(this.now().getTime() - retentionDays * 86_400_000);
    let total = 0;
    for (;;) {
      const deleted = await this.repository.deleteOlderThan(cutoff, 1000);
      total += deleted;
      if (deleted < 1000) return total;
    }
  }
}
