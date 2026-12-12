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
import { loadDatabaseUrl } from "./config.js";

const usage =
  'Usage: pnpm devices register "Device name" | get <uuid> | disable <uuid>';

async function main([command, value, ...rest]: string[]) {
  if (command === "--help" && value === undefined) {
    console.log(usage);
    return;
  }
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
    const registry = new DeviceRegistry(new PostgresDeviceRepository(pool));
    const device = await registry[command](value);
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
  if (err instanceof DeviceInputError) {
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
