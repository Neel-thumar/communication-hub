import type {
  SettingsRepository,
  SettingValue,
  StoredSetting,
} from "@hub/application";
import type { Pool } from "pg";

export class PostgresSettingsRepository implements SettingsRepository {
  constructor(private readonly pool: Pick<Pool, "query">) {}

  async loadAll(): Promise<Map<string, StoredSetting>> {
    const { rows } = await this.pool.query<{
      key: string;
      value: unknown;
      updated_at: Date;
      updated_by_name: string | null;
    }>(
      `SELECT s.key, s.value, s.updated_at, a.username AS updated_by_name
       FROM public.app_settings s
       LEFT JOIN public.accounts a ON a.id = s.updated_by`,
    );
    return new Map(
      rows.map((r) => [
        r.key,
        {
          value: r.value,
          updatedAt: r.updated_at,
          updatedByName: r.updated_by_name,
        },
      ]),
    );
  }

  async saveMany(
    entries: readonly { key: string; value: SettingValue }[],
    actorId: string | null,
    at: Date,
  ): Promise<void> {
    // One statement, so a set of changes lands together or not at all.
    await this.pool.query(
      `INSERT INTO public.app_settings (key, value, updated_at, updated_by)
       SELECT e.key, e.value, $3::timestamptz, $2::uuid
       FROM jsonb_to_recordset($1::jsonb) AS e(key text, value jsonb)
       ON CONFLICT (key) DO UPDATE
         SET value = EXCLUDED.value,
             updated_at = EXCLUDED.updated_at,
             updated_by = EXCLUDED.updated_by`,
      [JSON.stringify(entries), actorId, at],
    );
  }
}
