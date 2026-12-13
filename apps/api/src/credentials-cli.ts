import {
  AuditService,
  CredentialInputError,
  CredentialService,
  InputError,
} from "@hub/application";
import { HmacCredentialSecrets } from "@hub/auth";
import {
  createPostgresPool,
  PostgresAuditRepository,
  PostgresCredentialRepository,
} from "@hub/persistence-postgres";
import { parseArgs } from "node:util";
import { loadCredentialPepper, loadDatabaseUrl } from "./config.js";
import { resolveOwner } from "./owner.js";

const usage = `Usage:
  pnpm --silent credentials issue <device-uuid> --owner <username> --scopes a,b [--channels uuid,uuid] [--ttl-days N]
  pnpm --silent credentials revoke <credential-uuid> --owner <username>`;

class UsageError extends Error {}

function list(value: string | undefined): string[] | undefined {
  return value === undefined ? undefined : value.split(",").filter(Boolean);
}

async function main(argv: string[]) {
  if (argv[0] === "--help" && argv.length === 1) {
    console.log(usage);
    return;
  }

  let parsed: ReturnType<typeof parseArgs>;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        owner: { type: "string" },
        scopes: { type: "string" },
        channels: { type: "string" },
        "ttl-days": { type: "string" },
      },
    });
  } catch {
    throw new UsageError(usage);
  }

  const [command, id, ...rest] = parsed.positionals;
  const {
    owner: ownerName,
    scopes,
    channels,
    "ttl-days": ttl,
  } = parsed.values as Record<string, string | undefined>;
  const validRevoke =
    command === "revoke" &&
    scopes === undefined &&
    channels === undefined &&
    ttl === undefined;
  const validIssue = command === "issue" && scopes !== undefined;
  if (!id || rest.length !== 0 || !(validRevoke || validIssue)) {
    throw new UsageError(usage);
  }
  if (ttl !== undefined && !/^\d+$/.test(ttl)) {
    throw new UsageError("--ttl-days must be a whole number.");
  }

  const pool = createPostgresPool(loadDatabaseUrl(process.env));
  try {
    const service = new CredentialService(
      new PostgresCredentialRepository(pool),
      new HmacCredentialSecrets(loadCredentialPepper(process.env)),
    );
    const audit = new AuditService(new PostgresAuditRepository(pool), console);
    const owner = await resolveOwner(pool, ownerName);
    if (command === "revoke") {
      if (!(await service.revoke(owner.id, id))) {
        console.error("Credential not found.");
        process.exitCode = 1;
        return;
      }
      await audit.record({
        action: "credential.revoked",
        actorType: "operator",
        targetType: "credential",
        targetId: id.toLowerCase(),
      });
      console.log(JSON.stringify({ id: id.toLowerCase(), revoked: true }));
      return;
    }

    const { credential, token } = await service.issue({
      ownerId: owner.id,
      deviceId: id,
      scopes: list(scopes) ?? [],
      ...(channels !== undefined && {
        allowedChannelIds: list(channels) ?? [],
      }),
      ...(ttl !== undefined && { ttlDays: Number(ttl) }),
    });
    await audit.record({
      action: "credential.issued",
      actorType: "operator",
      targetType: "credential",
      targetId: credential.id,
      details: {
        deviceId: credential.deviceId,
        scopes: [...credential.scopes],
        channelCount: credential.allowedChannelIds.length,
        expiresAt: credential.expiresAt.toISOString(),
      },
    });
    // The token is shown once and is never stored or logged.
    console.log(JSON.stringify({ credential, token }));
  } finally {
    await pool.end();
  }
}

main(process.argv.slice(2)).catch((err: unknown) => {
  if (
    err instanceof UsageError ||
    err instanceof CredentialInputError ||
    err instanceof InputError ||
    (err instanceof Error &&
      /^(DATABASE_URL|CREDENTIAL_PEPPER) /.test(err.message))
  ) {
    console.error(err.message);
    process.exitCode = 2;
    return;
  }
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? err.code
      : undefined;
  const detail =
    typeof code === "string" && /^[A-Z0-9_]{1,40}$/.test(code)
      ? ` (${code})`
      : "";
  console.error(
    `Credential command failed${detail}. Check PostgreSQL and migrations.`,
  );
  process.exitCode = 1;
});
