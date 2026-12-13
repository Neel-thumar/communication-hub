import { AccountService, AuditService, InputError } from "@hub/application";
import { HmacCredentialSecrets, ScryptPasswordHasher } from "@hub/auth";
import {
  createPostgresPool,
  PostgresAccountRepository,
  PostgresAuditRepository,
} from "@hub/persistence-postgres";
import { parseArgs } from "node:util";
import process from "node:process";
import { loadCredentialPepper, loadDatabaseUrl } from "./config.js";

const usage = `Usage:
  pnpm --silent accounts create <username> [--role user|admin]
  pnpm --silent accounts set-password <username>
  pnpm --silent accounts set-role <username> <user|admin>
Admin is granted only here, never over HTTP. The first admin is made with
"create <username> --role admin". The password is read from a hidden prompt, or from stdin when piped
(first line, so it never appears in the process list or shell history).`;

class UsageError extends Error {}

function readHiddenLine(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const { stdin, stderr } = process;
    stderr.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";
    const finish = (error?: Error) => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.removeListener("data", onData);
      stderr.write("\n");
      if (error) reject(error);
      else resolve(value);
    };
    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === "\r" || char === "\n") return finish();
        if (char === "\u0003") return finish(new UsageError("Cancelled."));
        if (char === "\u007f" || char === "\b") {
          value = Array.from(value).slice(0, -1).join("");
        } else {
          value += char;
        }
      }
    };
    stdin.on("data", onData);
  });
}

async function readStdinLine(): Promise<string> {
  let data = "";
  process.stdin.setEncoding("utf8");
  for await (const chunk of process.stdin) data += chunk;
  return data.split(/\r?\n/, 1)[0] ?? "";
}

async function readPassword(confirm: boolean): Promise<string> {
  if (!process.stdin.isTTY) return readStdinLine();
  const password = await readHiddenLine("Password: ");
  if (confirm && password !== (await readHiddenLine("Repeat password: "))) {
    throw new UsageError("Passwords do not match.");
  }
  return password;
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
      options: { role: { type: "string" } },
    });
  } catch {
    throw new UsageError(usage);
  }
  const [command, username, extra, ...rest] = parsed.positionals;
  const role = parsed.values["role"] as string | undefined;
  const valid =
    username !== undefined &&
    rest.length === 0 &&
    ((command === "create" && extra === undefined) ||
      (command === "set-password" &&
        extra === undefined &&
        role === undefined) ||
      (command === "set-role" && extra !== undefined && role === undefined));
  if (!valid) throw new UsageError(usage);

  const databaseUrl = loadDatabaseUrl(process.env);
  const pepper = loadCredentialPepper(process.env);
  const password =
    command === "set-role" ? "" : await readPassword(command === "create");

  const pool = createPostgresPool(databaseUrl);
  try {
    const audit = new AuditService(new PostgresAuditRepository(pool), console);
    const service = new AccountService(
      new PostgresAccountRepository(pool),
      new ScryptPasswordHasher(),
      new HmacCredentialSecrets(pepper),
    );
    if (command === "create") {
      const account = await service.createAccount(
        username,
        password,
        (role ?? "user") as "user" | "admin",
      );
      await audit.record({
        action: "account.created",
        actorType: "operator",
        targetType: "account",
        targetId: account.id,
        targetLabel: account.username,
        details: { role: account.role },
      });
      console.log(JSON.stringify(account));
    } else if (command === "set-role") {
      const account = await service.setRole(username, extra ?? "");
      if (!account) {
        console.error("Account not found.");
        process.exitCode = 1;
        return;
      }
      await audit.record({
        action: "account.role_changed",
        actorType: "operator",
        targetType: "account",
        targetId: account.id,
        targetLabel: account.username,
        details: { role: account.role },
      });
      console.log(JSON.stringify(account));
    } else if (await service.setPassword(username, password)) {
      await audit.record({
        action: "account.password_changed",
        actorType: "operator",
        targetType: "account",
        targetLabel: username.trim().toLowerCase(),
      });
      console.log(
        JSON.stringify({
          username: username.trim().toLowerCase(),
          updated: true,
        }),
      );
    } else {
      console.error("Account not found.");
      process.exitCode = 1;
    }
  } finally {
    await pool.end();
  }
}

main(process.argv.slice(2)).catch((err: unknown) => {
  if (
    err instanceof UsageError ||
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
    `Accounts command failed${detail}. Check PostgreSQL and migrations.`,
  );
  process.exitCode = 1;
});
