import { AccountService, InputError } from "@hub/application";
import { HmacCredentialSecrets, ScryptPasswordHasher } from "@hub/auth";
import {
  PostgresAccountRepository,
  type createPostgresPool,
} from "@hub/persistence-postgres";

type Pool = ReturnType<typeof createPostgresPool>;

/**
 * Operator commands act on behalf of one account, named with `--owner`.
 * Devices and channels always belong to an account, so there is no default.
 */
export async function resolveOwner(
  pool: Pool,
  username: string | undefined,
): Promise<{ id: string; username: string }> {
  if (!username) throw new InputError("--owner <username> is required.");
  const service = new AccountService(
    new PostgresAccountRepository(pool),
    new ScryptPasswordHasher(),
    // Only used to look an account up; no secret is ever created here.
    new HmacCredentialSecrets("x".repeat(32)),
  );
  const account = await service.findByUsername(username);
  if (!account) throw new InputError("Unknown owner account.");
  return { id: account.id, username: account.username };
}
