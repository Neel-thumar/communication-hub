import {
  AuditService,
  DeviceInputError,
  DeviceRegistry,
} from "@hub/application";
import {
  createPostgresPool,
  PostgresAuditRepository,
  PostgresDeviceRepository,
} from "@hub/persistence-postgres";
import { InputError } from "@hub/application";
import { parseArgs } from "node:util";
import { loadDatabaseUrl } from "./config.js";
import { resolveOwner } from "./owner.js";

const usage =
  'Usage: pnpm devices register "Device name" --owner <username> | get <uuid> --owner <username> | disable <uuid> --owner <username>';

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
      options: { owner: { type: "string" } },
    });
  } catch {
    console.error(usage);
    process.exitCode = 2;
    return;
  }
  const [command, value, ...rest] = parsed.positionals;
  const ownerName = parsed.values["owner"] as string | undefined;
  if (
    value === undefined ||
    rest.length !== 0 ||
    (command !== "register" && command !== "get" && command !== "disable")
  ) {
    console.error(usage);
    process.exitCode = 2;
    return;
  }

  let databaseUrl: string;
  try {
    databaseUrl = loadDatabaseUrl(process.env);
  } catch (err) {
    if (!(err instanceof Error)) throw err;
    console.error(err.message);
    process.exitCode = 2;
    return;
  }

  const pool = createPostgresPool(databaseUrl);
  try {
    const owner = await resolveOwner(pool, ownerName);
    const registry = new DeviceRegistry(new PostgresDeviceRepository(pool));
    const device = await registry[command](owner.id, value);
    if (!device) {
      console.error("Device not found.");
      process.exitCode = 1;
      return;
    }
    if (command !== "get") {
      await new AuditService(new PostgresAuditRepository(pool), console).record(
        {
          action:
            command === "register" ? "device.registered" : "device.disabled",
          actorType: "operator",
          targetType: "device",
          targetId: device.id,
          targetLabel: device.name,
        },
      );
    }
    console.log(JSON.stringify(device));
  } finally {
    await pool.end();
  }
}

main(process.argv.slice(2)).catch((err: unknown) => {
  if (err instanceof DeviceInputError || err instanceof InputError) {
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
    `Device command failed${detail}. Check PostgreSQL and migrations.`,
  );
  process.exitCode = 1;
});
