import type {
  CallTargetOptions,
  ChannelMute,
  PushRepository,
  PushTarget,
} from "@hub/application";
import type { Pool } from "pg";

// The device can read channel $1 right now, the same rule as signing in with
// one of its tokens (see findForAuthentication).
const reachable = `
  FROM public.push_tokens p
  JOIN public.devices d ON d.id = p.device_id AND d.status = 'active'
  JOIN public.accounts a ON a.id = d.owner_id AND a.status = 'active'
  JOIN public.device_channels dc ON dc.device_id = d.id AND dc.channel_id = $1
  JOIN public.channels ch ON ch.id = dc.channel_id AND ch.status = 'active'
  JOIN public.channel_members cm
    ON cm.channel_id = dc.channel_id AND cm.account_id = d.owner_id
  WHERE EXISTS (
    SELECT 1 FROM public.credentials c
    WHERE c.device_id = d.id AND c.revoked_at IS NULL AND c.expires_at > now()
      AND 'channel:read' = ANY(c.scopes)
      AND (cardinality(c.allowed_channel_ids) = 0
           OR $1 = ANY(c.allowed_channel_ids)))`;

export class PostgresPushRepository implements PushRepository {
  constructor(private readonly client: Pick<Pool, "query">) {}

  async register(deviceId: string, token: string): Promise<void> {
    // Signing in again makes a new device on the same phone: the token moves.
    await this.client.query(
      "DELETE FROM public.push_tokens WHERE token = $2 AND device_id <> $1",
      [deviceId, token],
    );
    await this.client.query(
      `INSERT INTO public.push_tokens (device_id, token) VALUES ($1, $2)
       ON CONFLICT (device_id) DO UPDATE
         SET token = EXCLUDED.token, updated_at = now()`,
      [deviceId, token],
    );
  }

  async unregister(deviceId: string): Promise<void> {
    await this.client.query(
      "DELETE FROM public.push_tokens WHERE device_id = $1",
      [deviceId],
    );
  }

  async forget(token: string): Promise<void> {
    await this.client.query("DELETE FROM public.push_tokens WHERE token = $1", [
      token,
    ]);
  }

  async find(deviceId: string): Promise<PushTarget | null> {
    const { rows } = await this.client.query<{ token: string }>(
      `SELECT p.token FROM public.push_tokens p
       JOIN public.devices d ON d.id = p.device_id AND d.status = 'active'
       WHERE p.device_id = $1`,
      [deviceId],
    );
    return rows[0] ? { deviceId, token: rows[0].token } : null;
  }

  async messageTargets(
    channelId: string,
    exceptDeviceId: string,
  ): Promise<PushTarget[]> {
    const { rows } = await this.client.query<{ id: string; token: string }>(
      `SELECT d.id, p.token ${reachable}
         AND d.id <> $2
         AND NOT EXISTS (
           SELECT 1 FROM public.channel_mutes m
           WHERE m.device_id = d.id AND m.channel_id = $1
             AND (m.muted_until IS NULL OR m.muted_until > now()))`,
      [channelId, exceptDeviceId],
    );
    return rows.map((row) => ({ deviceId: row.id, token: row.token }));
  }

  async callTarget(
    channelId: string,
    callerDeviceId: string,
    options: CallTargetOptions,
  ): Promise<(PushTarget & { name: string }) | null> {
    const { rows } = await this.client.query<{
      id: string;
      token: string;
      name: string;
    }>(
      `SELECT d.id, p.token, d.name ${reachable}
         AND d.id <> $2 AND d.kind <> 'guest'
         AND ($4::uuid IS NULL OR d.id = $4)
         AND EXISTS (
           SELECT 1 FROM public.devices me
           WHERE me.id = $2
             AND (d.owner_id <> me.owner_id OR ($3 AND me.kind <> 'guest')))
       ORDER BY p.updated_at DESC LIMIT 1`,
      [channelId, callerDeviceId, options.own, options.deviceId ?? null],
    );
    const row = rows[0];
    return row ? { deviceId: row.id, token: row.token, name: row.name } : null;
  }

  async mute(
    deviceId: string,
    channelId: string,
    until: Date | null,
  ): Promise<void> {
    await this.client.query(
      `INSERT INTO public.channel_mutes (device_id, channel_id, muted_until)
       VALUES ($1, $2, $3)
       ON CONFLICT (device_id, channel_id) DO UPDATE
         SET muted_until = EXCLUDED.muted_until`,
      [deviceId, channelId, until],
    );
  }

  async unmute(deviceId: string, channelId: string): Promise<void> {
    await this.client.query(
      `DELETE FROM public.channel_mutes
       WHERE device_id = $1 AND channel_id = $2`,
      [deviceId, channelId],
    );
  }

  async mutes(deviceId: string): Promise<ChannelMute[]> {
    const { rows } = await this.client.query<{
      channel_id: string;
      muted_until: Date | null;
    }>(
      `SELECT channel_id, muted_until FROM public.channel_mutes
       WHERE device_id = $1 AND (muted_until IS NULL OR muted_until > now())
       ORDER BY channel_id`,
      [deviceId],
    );
    return rows.map((r) => ({ channelId: r.channel_id, until: r.muted_until }));
  }
}
