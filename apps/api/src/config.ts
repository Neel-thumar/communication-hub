import type { ObjectStoreConfig } from "./object-store.js";
import { minPepperLength } from "@hub/auth";
import { readFileSync } from "node:fs";
import { isIP } from "node:net";
import type { FcmConfig } from "./fcm.js";
import type { GoogleConfig } from "./google.js";
import { StartupError } from "./startup-error.js";

function readBoolean(
  env: NodeJS.ProcessEnv,
  name: string,
  fallback: boolean,
): boolean {
  const value = env[name];
  if (value === undefined) return fallback;
  if (value !== "true" && value !== "false") {
    throw new StartupError(`${name} must be 'true' or 'false'`);
  }
  return value === "true";
}

function readInteger(
  env: NodeJS.ProcessEnv,
  name: string,
  fallback: number,
  min: number,
  max: number,
) {
  const raw = env[name] ?? String(fallback);
  const value = Number(raw);
  if (!/^\d+$/.test(raw) || value < min || value > max) {
    throw new StartupError(`${name} must be an integer from ${min} to ${max}`);
  }
  return value;
}

export function loadCredentialPepper(env: NodeJS.ProcessEnv): string {
  const pepper = env.CREDENTIAL_PEPPER;
  if (!pepper || pepper.length < minPepperLength) {
    throw new StartupError(
      `CREDENTIAL_PEPPER must be set to at least ${minPepperLength} characters`,
    );
  }
  return pepper;
}

export function loadDatabaseUrl(env: NodeJS.ProcessEnv): string {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl || !URL.canParse(databaseUrl)) {
    throw new StartupError("DATABASE_URL must be a valid PostgreSQL URL");
  }

  const url = new URL(databaseUrl);
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    !url.hostname ||
    url.pathname.length < 2
  ) {
    throw new StartupError(
      "DATABASE_URL must specify a PostgreSQL host and database",
    );
  }
  return databaseUrl;
}

/**
 * The signing region: OBJECT_STORE_REGION if set; else taken from a
 * Backblaze B2 endpoint (s3.<region>.backblazeb2.com, which checks it);
 * else "auto" (Cloudflare R2, local stores).
 */
function storeRegion(endpoint: string, explicit: string | undefined): string {
  if (explicit?.trim()) return explicit.trim();
  const b2 = /^https?:\/\/s3\.([a-z0-9-]+)\.backblazeb2\.com/i.exec(endpoint);
  return b2?.[1]?.toLowerCase() ?? "auto";
}

/**
 * The Firebase service-account key for push notifications: the JSON itself or
 * its base64 in FCM_SERVICE_ACCOUNT, or a path in FCM_SERVICE_ACCOUNT_FILE.
 * Neither = push is off. Errors never repeat the value.
 */
function loadFcm(env: NodeJS.ProcessEnv): FcmConfig | null {
  const inline = env.FCM_SERVICE_ACCOUNT?.trim();
  const file = env.FCM_SERVICE_ACCOUNT_FILE?.trim();
  if (!inline && !file) return null;
  if (inline && file) {
    throw new StartupError(
      "Set only one of FCM_SERVICE_ACCOUNT and FCM_SERVICE_ACCOUNT_FILE",
    );
  }
  let key: Record<string, unknown> | null;
  try {
    const text = file
      ? readFileSync(file, "utf8")
      : inline!.startsWith("{")
        ? inline!
        : Buffer.from(inline!, "base64").toString("utf8");
    key = JSON.parse(text) as Record<string, unknown> | null;
  } catch {
    throw new StartupError(
      "The FCM service account could not be read as JSON (or base64 of it)",
    );
  }
  const { project_id, client_email, private_key } = key ?? {};
  if (
    typeof project_id !== "string" ||
    typeof client_email !== "string" ||
    typeof private_key !== "string" ||
    !private_key.includes("PRIVATE KEY")
  ) {
    throw new StartupError(
      "The FCM service account needs project_id, client_email and private_key",
    );
  }
  return {
    projectId: project_id,
    clientEmail: client_email,
    privateKey: private_key,
  };
}

/** Sign in with Google: both values of the OAuth client, or none (off). */
function loadGoogle(env: NodeJS.ProcessEnv): GoogleConfig | null {
  const clientId = env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId && !clientSecret) return null;
  if (!clientId || !clientSecret) {
    throw new StartupError(
      "Google sign-in needs both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (or none)",
    );
  }
  if (!clientId.endsWith(".apps.googleusercontent.com")) {
    throw new StartupError(
      "GOOGLE_CLIENT_ID must end in .apps.googleusercontent.com",
    );
  }
  return { clientId, clientSecret };
}

export function loadConfig(env: NodeJS.ProcessEnv) {
  const databaseUrl = loadDatabaseUrl(env);
  const host = env.HOST ?? "127.0.0.1";
  if (!isIP(host)) {
    throw new StartupError("HOST must be an IP address");
  }

  const rawPort = env.PORT ?? "3000";
  const port = Number(rawPort);
  if (!/^\d+$/.test(rawPort) || port < 1 || port > 65_535) {
    throw new StartupError("PORT must be an integer from 1 through 65535");
  }

  const cookieSecure = readBoolean(env, "ADMIN_COOKIE_SECURE", true);
  const trustProxy = readBoolean(env, "TRUST_PROXY", false);
  if (env.TRUST_PROXY !== undefined && env.TRUST_PROXY_HOPS !== undefined) {
    throw new StartupError("Set only one of TRUST_PROXY and TRUST_PROXY_HOPS");
  }
  const trustedProxyHops = readInteger(
    env,
    "TRUST_PROXY_HOPS",
    trustProxy ? 1 : 0,
    0,
    5,
  );
  const databaseConnectTimeoutMs = readInteger(
    env,
    "DATABASE_CONNECT_TIMEOUT_MS",
    2000,
    500,
    30000,
  );
  const production = env.NODE_ENV === "production";
  const liveWebSocketEnabled = readBoolean(
    env,
    "LIVE_WEBSOCKET_ENABLED",
    !production,
  );

  if (production && !cookieSecure) {
    throw new StartupError("ADMIN_COOKIE_SECURE must be true in production");
  }
  if (production) {
    const url = new URL(databaseUrl);
    const tlsModes = url.searchParams.getAll("sslmode");
    const local =
      !url.searchParams.has("host") &&
      ["127.0.0.1", "[::1]", "localhost"].includes(url.hostname);
    if (!local && (tlsModes.length !== 1 || tlsModes[0] !== "verify-full")) {
      throw new StartupError(
        "Production DATABASE_URL for remote PostgreSQL requires sslmode=verify-full",
      );
    }
  }

  const rawRetention = env.AUDIT_RETENTION_DAYS ?? "90";
  const auditRetentionDays = Number(rawRetention);
  if (
    !/^\d+$/.test(rawRetention) ||
    auditRetentionDays < 1 ||
    auditRetentionDays > 3650
  ) {
    throw new StartupError(
      "AUDIT_RETENTION_DAYS must be an integer from 1 to 3650",
    );
  }

  // SHA-256 fingerprints of the LinkWell app's signing certificate, for
  // Android App Links (phone links open the app instead of the browser).
  const androidAppFingerprints = (env.ANDROID_APP_CERT_SHA256 ?? "")
    .split(",")
    .map((f) => f.trim().toUpperCase())
    .filter(Boolean);
  for (const f of androidAppFingerprints) {
    if (!/^(?:[0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(f)) {
      throw new StartupError(
        "ANDROID_APP_CERT_SHA256 must be SHA-256 fingerprints like AB:CD:... (32 pairs), separated by commas",
      );
    }
  }

  // Object storage (Cloudflare R2 or any S3-compatible store) for shared
  // files and profile photos: all four values, or none (features off).
  const storeKeys = [
    "OBJECT_STORE_ENDPOINT",
    "OBJECT_STORE_BUCKET",
    "OBJECT_STORE_ACCESS_KEY_ID",
    "OBJECT_STORE_SECRET_ACCESS_KEY",
  ] as const;
  const storeSet = storeKeys.filter((key) => (env[key] ?? "").trim() !== "");
  if (storeSet.length > 0 && storeSet.length < storeKeys.length) {
    throw new StartupError(
      `Object storage needs all of ${storeKeys.join(", ")} (or none)`,
    );
  }
  let objectStore: ObjectStoreConfig | null = null;
  if (storeSet.length === storeKeys.length) {
    const endpoint = env.OBJECT_STORE_ENDPOINT!.trim();
    if (!/^https?:\/\/[^\s/]+(\/.*)?$/.test(endpoint)) {
      throw new StartupError("OBJECT_STORE_ENDPOINT must be an http(s) URL");
    }
    if (production && !endpoint.startsWith("https://")) {
      throw new StartupError(
        "OBJECT_STORE_ENDPOINT must use https in production",
      );
    }
    objectStore = {
      endpoint,
      bucket: env.OBJECT_STORE_BUCKET!.trim(),
      accessKeyId: env.OBJECT_STORE_ACCESS_KEY_ID!.trim(),
      secretAccessKey: env.OBJECT_STORE_SECRET_ACCESS_KEY!.trim(),
      region: storeRegion(endpoint, env.OBJECT_STORE_REGION),
    };
  }

  return {
    databaseUrl,
    androidAppFingerprints,
    objectStore,
    fcm: loadFcm(env),
    google: loadGoogle(env),
    credentialPepper: loadCredentialPepper(env),
    host,
    port,
    cookieSecure,
    trustedProxyHops,
    databaseConnectTimeoutMs,
    production,
    liveWebSocketEnabled,
    auditRetentionDays,
  };
}
