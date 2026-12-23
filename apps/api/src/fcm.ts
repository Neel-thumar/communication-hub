import type { PushNote, PushResult, PushSender } from "@hub/application";
import { createSign } from "node:crypto";

/** The parts of a Firebase service-account key the hub uses. Secret. */
export interface FcmConfig {
  readonly projectId: string;
  readonly clientEmail: string;
  readonly privateKey: string;
}

const tokenUrl = "https://oauth2.googleapis.com/token";
const scope = "https://www.googleapis.com/auth/firebase.messaging";
const timeoutMs = 10_000;

export interface FcmDeps {
  fetch?: typeof fetch;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  logger?: { warn(details: object, message: string): void };
}

const base64url = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

/**
 * Sends pushes with FCM's HTTP v1 API, without the Firebase SDK. Uses the
 * stable `android` block with data only: the app gets the ids and builds the
 * notification itself. (`android_v2` was still a preview on 2026-12-23.)
 */
export function createFcmSender(
  config: FcmConfig,
  deps: FcmDeps = {},
): PushSender {
  const request = deps.fetch ?? fetch;
  const now = deps.now ?? (() => Date.now());
  const sleep =
    deps.sleep ?? ((ms) => new Promise<void>((done) => setTimeout(done, ms)));
  const sendUrl = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(config.projectId)}/messages:send`;
  let access: { token: string; until: number } | undefined;
  let pending: Promise<string> | undefined;

  async function fetchAccess(): Promise<string> {
    const at = Math.floor(now() / 1000);
    const unsigned = `${base64url({ alg: "RS256", typ: "JWT" })}.${base64url({
      iss: config.clientEmail,
      scope,
      aud: tokenUrl,
      iat: at,
      exp: at + 3600,
    })}`;
    const signature = createSign("RSA-SHA256")
      .update(unsigned)
      .sign(config.privateKey, "base64url");
    const response = await request(tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: `${unsigned}.${signature}`,
      }).toString(),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      throw new Error(`Google sign-in failed with HTTP ${response.status}`);
    }
    const body = (await response.json()) as {
      access_token: string;
      expires_in: number;
    };
    access = {
      token: body.access_token,
      until: now() + (body.expires_in - 300) * 1000,
    };
    return access.token;
  }

  // One sign-in at a time, reused until shortly before it expires.
  function accessToken(): Promise<string> {
    if (access && access.until > now()) return Promise.resolve(access.token);
    pending ??= fetchAccess().finally(() => (pending = undefined));
    return pending;
  }

  async function attempt(
    note: PushNote,
  ): Promise<PushResult | { retryMs: number }> {
    const response = await request(sendUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${await accessToken()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: {
          token: note.token,
          data: note.data,
          android: { priority: "HIGH", ttl: `${note.ttlSeconds}s` },
        },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = (await response.json().catch(() => null)) as {
      error?: {
        details?: {
          errorCode?: string;
          fieldViolations?: { field?: string }[];
        }[];
      };
    } | null;
    if (response.ok) return "sent";
    const details = body?.error?.details ?? [];
    const code = details.find((d) => d.errorCode)?.errorCode;
    // Uninstalled or replaced; another Firebase project's; never a real token.
    if (
      code === "UNREGISTERED" ||
      code === "SENDER_ID_MISMATCH" ||
      details.some((d) =>
        d.fieldViolations?.some((v) => v.field === "message.token"),
      )
    ) {
      return "gone";
    }
    // Our own sign-in went stale: get a new one and try again.
    if (response.status === 401) {
      access = undefined;
      return { retryMs: 0 };
    }
    if (response.status === 500 || response.status === 503) {
      const after = Number(response.headers.get("retry-after"));
      return { retryMs: after > 0 ? after * 1000 : 1000 };
    }
    // Never log the token or Google's message (it can repeat the token).
    deps.logger?.warn({ status: response.status, code }, "Push was refused");
    return "failed";
  }

  return {
    async send(note) {
      const first = await attempt(note);
      if (typeof first === "string") return first;
      if (first.retryMs > 10_000) return "failed";
      if (first.retryMs > 0) await sleep(first.retryMs);
      const second = await attempt(note);
      return typeof second === "string" ? second : "failed";
    },
  };
}
