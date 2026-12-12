import type { Pool } from "pg";

interface ChannelUsage {
  id: string;
  name: string;
  status: "active" | "disabled";
  retainedMessages: number;
  retentionCount: number;
  maxPayloadBytes: number;
}

const channelLimit = 100;

export async function readPostgresStorage(client: Pick<Pool, "query">) {
  const { rows } = await client.query<{
    messages_bytes: string;
    audit_bytes: string;
    channels: ChannelUsage[];
  }>(
    `WITH recent_channels AS (
    SELECT id, name, status, retention_count, max_payload_bytes, created_at
    FROM public.channels ORDER BY created_at DESC, id DESC LIMIT $1
  )
  SELECT pg_total_relation_size('public.messages') AS messages_bytes,
         pg_total_relation_size('public.audit_events') AS audit_bytes,
         COALESCE((
           SELECT json_agg(json_build_object(
             'id', c.id, 'name', c.name, 'status', c.status,
             'retainedMessages', (SELECT count(*) FROM public.messages m WHERE m.channel_id = c.id),
             'retentionCount', c.retention_count, 'maxPayloadBytes', c.max_payload_bytes
           ) ORDER BY c.created_at DESC, c.id DESC)
           FROM recent_channels c
         ), '[]'::json) AS channels`,
    [channelLimit + 1],
  );
  const row = rows[0];
  if (!row) throw new Error("PostgreSQL storage snapshot returned no row");
  return {
    messagesBytes: Number(row.messages_bytes),
    auditBytes: Number(row.audit_bytes),
    channels: row.channels.slice(0, channelLimit),
    moreChannels: row.channels.length > channelLimit,
  };
}
