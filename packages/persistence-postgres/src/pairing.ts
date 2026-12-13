import type { PairingRepository } from "@hub/application";
import { isCredentialScope, type CredentialScope } from "@hub/domain";
import { Buffer } from "node:buffer";
import type { Pool } from "pg";
import { maxOpenPairingCodesPerDevice } from "@hub/application";

export class PostgresPairingRepository implements PairingRepository {
  constructor(private readonly client: Pick<Pool, "query">) {}

  async create(
    input: Parameters<PairingRepository["create"]>[0],
  ): Promise<"ok" | "device_missing" | "too_many" | "duplicate"> {
    try {
      // One statement: only the owner's active device, and at most a few
      // unused codes per device at a time.
      const result = await this.client.query(
        `INSERT INTO public.pairing_codes
           (code_hash, owner_id, device_id, scopes, ttl_days, created_at, expires_at)
         SELECT $1, $2, d.id, $4::text[], $5, $6::timestamptz, $7::timestamptz
         FROM public.devices d
         WHERE d.id = $3 AND d.owner_id = $2 AND d.status = 'active'
           AND d.kind <> 'guest'
           AND (SELECT count(*) FROM public.pairing_codes p
                WHERE p.device_id = d.id AND p.used_at IS NULL
                  AND p.expires_at > $6::timestamptz) < $8`,
        [
          Buffer.from(input.codeHash),
          input.ownerId,
          input.deviceId,
          input.scopes,
          input.ttlDays,
          input.at,
          input.expiresAt,
          maxOpenPairingCodesPerDevice,
        ],
      );
      if (result.rowCount === 1) return "ok";
    } catch (error) {
      // 23505: this code hash already exists; the caller makes another code.
      if ((error as { code?: string }).code === "23505") return "duplicate";
      throw error;
    }
    const { rowCount } = await this.client.query(
      `SELECT 1 FROM public.devices
       WHERE id = $1 AND owner_id = $2 AND status = 'active' AND kind <> 'guest'`,
      [input.deviceId, input.ownerId],
    );
    return rowCount === 1 ? "too_many" : "device_missing";
  }

  async consume(codeHash: Uint8Array, at: Date) {
    const {
      rows: [row],
    } = await this.client.query<{
      owner_id: string;
      device_id: string;
      name: string;
      scopes: string[];
      ttl_days: number;
    }>(
      `UPDATE public.pairing_codes p SET used_at = $2::timestamptz
       FROM public.devices d, public.accounts a
       WHERE p.code_hash = $1 AND p.used_at IS NULL
         AND p.expires_at > $2::timestamptz
         AND d.id = p.device_id AND d.status = 'active'
         AND a.id = p.owner_id AND a.status = 'active'
       RETURNING p.owner_id, p.device_id, d.name, p.scopes, p.ttl_days`,
      [Buffer.from(codeHash), at],
    );
    if (!row) return null;
    return {
      ownerId: row.owner_id,
      deviceId: row.device_id,
      deviceName: row.name,
      // Unknown scopes in a row are dropped, never granted.
      scopes: row.scopes.filter(isCredentialScope) as CredentialScope[],
      ttlDays: row.ttl_days,
    };
  }
}
