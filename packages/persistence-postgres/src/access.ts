import type { Assignment, AssignmentRepository } from "@hub/application";
import type { Pool } from "pg";

export class PostgresAssignmentRepository implements AssignmentRepository {
  constructor(private readonly client: Pick<Pool, "query">) {}

  async assign(deviceId: string, channelId: string): Promise<boolean> {
    // The SELECT makes a missing device or channel insert nothing.
    const { rows } = await this.client.query(
      `WITH ins AS (
         INSERT INTO public.device_channels (device_id, channel_id)
         SELECT d.id, c.id FROM public.devices d, public.channels c
         WHERE d.id = $1 AND c.id = $2
         ON CONFLICT DO NOTHING
         RETURNING 1
       )
       SELECT 1 FROM ins
       UNION ALL
       SELECT 1 FROM public.device_channels
       WHERE device_id = $1 AND channel_id = $2`,
      [deviceId, channelId],
    );
    return rows.length > 0;
  }

  async unassign(deviceId: string, channelId: string): Promise<boolean> {
    const { rowCount } = await this.client.query(
      `DELETE FROM public.device_channels
       WHERE device_id = $1 AND channel_id = $2`,
      [deviceId, channelId],
    );
    return (rowCount ?? 0) > 0;
  }

  async list(filter: {
    deviceId?: string;
    channelId?: string;
  }): Promise<Assignment[]> {
    const { rows } = await this.client.query<{
      device_id: string;
      channel_id: string;
      assigned_at: Date;
    }>(
      `SELECT device_id, channel_id, assigned_at FROM public.device_channels
       WHERE ($1::uuid IS NULL OR device_id = $1)
         AND ($2::uuid IS NULL OR channel_id = $2)
       ORDER BY assigned_at DESC, device_id, channel_id LIMIT 5000`,
      [filter.deviceId ?? null, filter.channelId ?? null],
    );
    return rows.map((row) => ({
      deviceId: row.device_id,
      channelId: row.channel_id,
      assignedAt: row.assigned_at,
    }));
  }
}
