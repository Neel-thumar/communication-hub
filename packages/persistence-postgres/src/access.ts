import type { Assignment, AssignmentRepository } from "@hub/application";
import type { Pool } from "pg";

export class PostgresAssignmentRepository implements AssignmentRepository {
  constructor(private readonly client: Pick<Pool, "query">) {}

  async assign(
    ownerId: string,
    deviceId: string,
    channelId: string,
  ): Promise<boolean> {
    // The SELECT inserts nothing unless the device is the owner's AND the
    // owner is a member of the channel, so nobody attaches a device to a
    // channel they don't belong to.
    const { rows } = await this.client.query(
      `WITH ins AS (
         INSERT INTO public.device_channels (device_id, channel_id)
         SELECT d.id, c.id FROM public.devices d, public.channels c
         WHERE d.id = $1 AND c.id = $2 AND d.owner_id = $3
           AND EXISTS (
             SELECT 1 FROM public.channel_members cm
             WHERE cm.channel_id = c.id AND cm.account_id = $3)
         ON CONFLICT DO NOTHING
         RETURNING 1
       )
       SELECT 1 FROM ins
       UNION ALL
       SELECT 1 FROM public.device_channels dc
       JOIN public.devices d ON d.id = dc.device_id
       WHERE dc.device_id = $1 AND dc.channel_id = $2 AND d.owner_id = $3`,
      [deviceId, channelId, ownerId],
    );
    return rows.length > 0;
  }

  async unassign(
    ownerId: string,
    deviceId: string,
    channelId: string,
  ): Promise<boolean> {
    const { rowCount } = await this.client.query(
      `DELETE FROM public.device_channels dc
       USING public.devices d
       WHERE dc.device_id = $1 AND dc.channel_id = $2
         AND d.id = dc.device_id AND d.owner_id = $3`,
      [deviceId, channelId, ownerId],
    );
    return (rowCount ?? 0) > 0;
  }

  async list(
    ownerId: string,
    filter: { deviceId?: string; channelId?: string },
  ): Promise<Assignment[]> {
    const { rows } = await this.client.query<{
      device_id: string;
      channel_id: string;
      assigned_at: Date;
    }>(
      `SELECT dc.device_id, dc.channel_id, dc.assigned_at
       FROM public.device_channels dc
       JOIN public.devices d ON d.id = dc.device_id
       WHERE d.owner_id = $3 AND d.kind = 'device'
         AND ($1::uuid IS NULL OR dc.device_id = $1)
         AND ($2::uuid IS NULL OR dc.channel_id = $2)
       ORDER BY dc.assigned_at DESC, dc.device_id, dc.channel_id LIMIT 5000`,
      [filter.deviceId ?? null, filter.channelId ?? null, ownerId],
    );
    return rows.map((row) => ({
      deviceId: row.device_id,
      channelId: row.channel_id,
      assignedAt: row.assigned_at,
    }));
  }

  async forDevice(
    ownerId: string,
    deviceId: string,
  ): Promise<{
    assignedChannelIds: string[];
    readOnlyChannelIds: string[];
    historyFloors: Record<string, string>;
  } | null> {
    const { rows } = await this.client.query<{
      channel_id: string | null;
      role: string | null;
      floor: string | null;
    }>(
      `SELECT dc.channel_id,
              CASE WHEN g.id IS NOT NULL THEN g.role ELSE cm.role END AS role,
              (CASE WHEN g.id IS NOT NULL THEN g.history_from_seq
                    ELSE cm.history_from_seq END)::text AS floor
       FROM public.devices d
       LEFT JOIN public.device_channels dc ON dc.device_id = d.id
       LEFT JOIN public.channel_members cm
         ON cm.channel_id = dc.channel_id AND cm.account_id = d.owner_id
       LEFT JOIN public.channel_guests g
         ON g.device_id = d.id AND g.channel_id = dc.channel_id
       WHERE d.id = $1 AND d.owner_id = $2`,
      [deviceId, ownerId],
    );
    if (rows.length === 0) return null;
    const usable = rows.filter(
      (
        row,
      ): row is { channel_id: string; role: string; floor: string | null } =>
        row.channel_id !== null && row.role !== null,
    );
    return {
      assignedChannelIds: usable.map((row) => row.channel_id),
      readOnlyChannelIds: usable
        .filter((row) => row.role === "readonly")
        .map((row) => row.channel_id),
      historyFloors: Object.fromEntries(
        usable
          .filter((row) => row.floor !== null)
          .map((row) => [row.channel_id, row.floor as string]),
      ),
    };
  }
}
