import type {
  AvatarRecord,
  AvatarRepository,
  AvatarType,
  BlobRecord,
  BlobRepository,
  PeerRepository,
  PeerRow,
} from "@hub/application";
import type { Pool } from "pg";

// A device reaches a channel when it is attached and its owner is a member
// (guests are devices of the channel owner, so they pass the same check).
const reaches = (device: string, channel: string) => `EXISTS (
  SELECT 1 FROM public.device_channels dc
  JOIN public.channel_members cm
    ON cm.channel_id = dc.channel_id AND cm.account_id = ${device}.owner_id
  WHERE dc.device_id = ${device}.id AND dc.channel_id = ${channel})`;

/** Other devices in a device's chats, for presence and profile photos. */
export class PostgresPeerRepository implements PeerRepository {
  constructor(private readonly client: Pick<Pool, "query">) {}

  async peers(
    deviceId: string,
    channelIds: readonly string[],
    limit: number,
  ): Promise<PeerRow[]> {
    if (channelIds.length === 0) return [];
    const { rows } = await this.client.query<{
      id: string;
      name: string;
      relation: PeerRow["relation"];
      channel_ids: string[];
      last_seen_at: Date | null;
      avatar_updated_at: Date | null;
    }>(
      `SELECT d.id, d.name,
              CASE WHEN d.kind = 'guest' THEN 'guest'
                   WHEN d.owner_id <> me.owner_id THEN 'other'
                   WHEN me.kind = 'guest' THEN 'guest'
                   ELSE 'own' END AS relation,
              array_agg(DISTINCT dc.channel_id) AS channel_ids,
              d.last_seen_at, d.avatar_updated_at
       FROM public.device_channels dc
       JOIN public.devices d ON d.id = dc.device_id
       JOIN public.devices me ON me.id = $2
       JOIN public.channel_members cm
         ON cm.channel_id = dc.channel_id AND cm.account_id = d.owner_id
       WHERE dc.channel_id = ANY($1::uuid[]) AND d.id <> $2
         AND d.status = 'active'
       GROUP BY d.id, me.id
       ORDER BY d.name, d.id
       LIMIT $3`,
      [channelIds, deviceId, limit],
    );
    return rows.map((row) => ({
      deviceId: row.id,
      name: row.name,
      relation: row.relation,
      channelIds: row.channel_ids,
      lastSeenAt: row.last_seen_at,
      avatarUpdatedAt: row.avatar_updated_at,
    }));
  }

  async saveLastSeen(deviceId: string, at: Date): Promise<void> {
    await this.client.query(
      `UPDATE public.devices SET last_seen_at = $2
       WHERE id = $1 AND (last_seen_at IS NULL OR last_seen_at < $2)`,
      [deviceId, at],
    );
  }
}

export class PostgresAvatarRepository implements AvatarRepository {
  constructor(private readonly client: Pick<Pool, "query">) {}

  async find(deviceId: string): Promise<AvatarRecord | null> {
    const { rows } = await this.client.query<{
      avatar_key: string;
      avatar_type: AvatarType;
      avatar_bytes: number;
      avatar_updated_at: Date;
    }>(
      `SELECT avatar_key, avatar_type, avatar_bytes, avatar_updated_at
       FROM public.devices
       WHERE id = $1 AND status = 'active' AND avatar_key IS NOT NULL`,
      [deviceId],
    );
    const row = rows[0];
    return row
      ? {
          key: row.avatar_key,
          type: row.avatar_type,
          bytes: row.avatar_bytes,
          updatedAt: row.avatar_updated_at,
        }
      : null;
  }

  async set(
    deviceId: string,
    avatar: AvatarRecord | null,
  ): Promise<AvatarRecord | null> {
    // The old values come from a self-join on the row before the update.
    const { rows } = await this.client.query<{
      old_key: string | null;
      old_type: AvatarType | null;
      old_bytes: number | null;
      old_updated_at: Date | null;
    }>(
      `UPDATE public.devices d
       SET avatar_key = $2, avatar_type = $3, avatar_bytes = $4,
           avatar_updated_at = $5
       FROM public.devices old
       WHERE d.id = $1 AND old.id = d.id
       RETURNING old.avatar_key AS old_key, old.avatar_type AS old_type,
                 old.avatar_bytes AS old_bytes,
                 old.avatar_updated_at AS old_updated_at`,
      [
        deviceId,
        avatar?.key ?? null,
        avatar?.type ?? null,
        avatar?.bytes ?? null,
        avatar?.updatedAt ?? null,
      ],
    );
    const row = rows[0];
    return row?.old_key
      ? {
          key: row.old_key,
          type: row.old_type!,
          bytes: row.old_bytes!,
          updatedAt: row.old_updated_at!,
        }
      : null;
  }

  async reaches(
    deviceId: string,
    channelIds: readonly string[],
  ): Promise<boolean> {
    if (channelIds.length === 0) return false;
    const { rowCount } = await this.client.query(
      `SELECT 1 FROM public.devices d, unnest($2::uuid[]) AS ch(id)
       WHERE d.id = $1 AND d.status = 'active' AND ${reaches("d", "ch.id")}
       LIMIT 1`,
      [deviceId, channelIds],
    );
    return rowCount === 1;
  }
}

interface BlobRow {
  id: string;
  channel_id: string;
  uploader_device_id: string;
  owner_id: string;
  object_key: string;
  size: string;
  status: BlobRecord["status"];
  created_at: Date;
  upload_expires_at: Date;
  expires_at: Date;
  deleted_at: Date | null;
}

const blobColumns = `id, channel_id, uploader_device_id, owner_id, object_key,
  size::text AS size, status, created_at, upload_expires_at, expires_at,
  deleted_at`;

function toBlob(row: BlobRow): BlobRecord {
  return {
    id: row.id,
    channelId: row.channel_id,
    uploaderDeviceId: row.uploader_device_id,
    ownerId: row.owner_id,
    objectKey: row.object_key,
    size: Number(row.size),
    status: row.status,
    createdAt: row.created_at,
    uploadExpiresAt: row.upload_expires_at,
    expiresAt: row.expires_at,
    deletedAt: row.deleted_at,
  };
}

export class PostgresBlobRepository implements BlobRepository {
  constructor(private readonly client: Pick<Pool, "query">) {}

  async create(
    input: Parameters<BlobRepository["create"]>[0],
  ): Promise<{ blob: BlobRecord; recipients: number } | "quota"> {
    // One statement: the quota check, the file and its recipients (every
    // active device that can read the channel now, except the uploader).
    const { rows } = await this.client.query<BlobRow & { recipients: number }>(
      `WITH used AS (
         SELECT COALESCE(sum(size), 0) AS bytes FROM public.blobs
         WHERE owner_id = $3 AND deleted_at IS NULL),
       ins AS (
         INSERT INTO public.blobs
           (channel_id, uploader_device_id, owner_id, object_key, size,
            created_at, upload_expires_at, expires_at)
         SELECT $1, $2, $3, $4, $5::bigint, $6, $7, $8 FROM used
         WHERE used.bytes + $5::bigint <= $9::bigint
         RETURNING *),
       rec AS (
         INSERT INTO public.blob_recipients (blob_id, device_id)
         SELECT ins.id, d.id
         FROM ins
         JOIN public.device_channels dc ON dc.channel_id = ins.channel_id
         JOIN public.devices d ON d.id = dc.device_id
         JOIN public.channel_members cm
           ON cm.channel_id = dc.channel_id AND cm.account_id = d.owner_id
         WHERE d.status = 'active' AND d.id <> ins.uploader_device_id
         RETURNING 1)
       SELECT ins.id, ins.channel_id, ins.uploader_device_id, ins.owner_id,
              ins.object_key, ins.size::text AS size, ins.status,
              ins.created_at, ins.upload_expires_at, ins.expires_at,
              ins.deleted_at, (SELECT count(*) FROM rec)::int AS recipients
       FROM ins`,
      [
        input.channelId,
        input.uploaderDeviceId,
        input.ownerId,
        input.objectKey,
        input.size,
        input.at,
        input.uploadExpiresAt,
        input.expiresAt,
        input.quotaBytes,
      ],
    );
    const row = rows[0];
    return row ? { blob: toBlob(row), recipients: row.recipients } : "quota";
  }

  async find(id: string): Promise<BlobRecord | null> {
    const { rows } = await this.client.query<BlobRow>(
      `SELECT ${blobColumns} FROM public.blobs WHERE id = $1`,
      [id],
    );
    return rows[0] ? toBlob(rows[0]) : null;
  }

  async markReady(id: string): Promise<boolean> {
    const { rowCount } = await this.client.query(
      `UPDATE public.blobs SET status = 'ready'
       WHERE id = $1 AND status = 'pending' AND deleted_at IS NULL`,
      [id],
    );
    return rowCount === 1;
  }

  async ack(
    id: string,
    deviceId: string,
    at: Date,
  ): Promise<{ allDone: boolean }> {
    // The final SELECT sees the rows as they were before this statement, so
    // "done" = this device is a recipient and every OTHER one had acked.
    const { rows } = await this.client.query<{ all_done: boolean }>(
      `WITH upd AS (
         UPDATE public.blob_recipients SET acked_at = $3
         WHERE blob_id = $1 AND device_id = $2 AND acked_at IS NULL)
       SELECT EXISTS (SELECT 1 FROM public.blob_recipients
                      WHERE blob_id = $1 AND device_id = $2)
          AND NOT EXISTS (SELECT 1 FROM public.blob_recipients
                          WHERE blob_id = $1 AND device_id <> $2
                            AND acked_at IS NULL) AS all_done`,
      [id, deviceId, at],
    );
    return { allDone: rows[0]?.all_done ?? false };
  }

  async markDeleted(id: string, at: Date): Promise<boolean> {
    const { rowCount } = await this.client.query(
      `UPDATE public.blobs SET deleted_at = $2
       WHERE id = $1 AND deleted_at IS NULL`,
      [id, at],
    );
    return rowCount === 1;
  }

  async expired(at: Date, limit: number): Promise<BlobRecord[]> {
    const { rows } = await this.client.query<BlobRow>(
      `SELECT ${blobColumns} FROM public.blobs
       WHERE deleted_at IS NULL
         AND (expires_at <= $1 OR (status = 'pending' AND upload_expires_at <= $1))
       ORDER BY expires_at LIMIT $2`,
      [at, limit],
    );
    return rows.map(toBlob);
  }

  async purgeDeleted(before: Date, limit: number): Promise<number> {
    const { rowCount } = await this.client.query(
      `DELETE FROM public.blobs WHERE id IN (
         SELECT id FROM public.blobs
         WHERE deleted_at IS NOT NULL AND deleted_at < $1 LIMIT $2)`,
      [before, limit],
    );
    return rowCount ?? 0;
  }
}
