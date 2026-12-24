import { createHash, createPublicKey, verify } from "node:crypto";
import type { JsonWebKey, KeyObject } from "node:crypto";

/** The Google OAuth client ("Web application" type). The secret is secret. */
export interface GoogleConfig {
  readonly clientId: string;
  readonly clientSecret: string;
}

export interface GoogleIdentity {
  /** Google's stable id for the person; the email address can change. */
  readonly subject: string;
  readonly email: string | null;
}

/** The ID token is damaged, expired, forged or made for somebody else's app. */
export class GoogleTokenError extends Error {}

export interface GoogleSignIn {
  /** Public. An Android app passes it to Google as its `serverClientId`. */
  readonly clientId: string;
  authorizeUrl(input: {
    redirectUri: string;
    state: string;
    nonce: string;
    codeVerifier: string;
  }): string;
  /** Trades the one-time code for who signed in. Throws when Google refuses. */
  identify(input: {
    code: string;
    redirectUri: string;
    nonce: string;
    codeVerifier: string;
  }): Promise<GoogleIdentity>;
  /**
   * Who an ID token that an app got from Google on the phone belongs to; its
   * signature is checked. Throws `GoogleTokenError` for a bad token, another
   * error when Google's keys can't be fetched.
   */
  verifyIdToken(idToken: string): Promise<GoogleIdentity>;
}

const authorizeEndpoint = "https://accounts.google.com/o/oauth2/v2/auth";
const tokenEndpoint = "https://oauth2.googleapis.com/token";
const keysEndpoint = "https://www.googleapis.com/oauth2/v3/certs";
const issuers = new Set(["https://accounts.google.com", "accounts.google.com"]);
const timeoutMs = 10_000;
const clockSkewSeconds = 60;
const defaultKeysMs = 60 * 60 * 1000;
/** An unknown key id asks Google again, but not more often than this. */
const minKeysRefreshMs = 60 * 1000;

function decodePart(part: string | undefined): Record<string, unknown> {
  const value: unknown = JSON.parse(
    Buffer.from(part ?? "", "base64url").toString(),
  );
  if (typeof value !== "object" || value === null) throw new Error();
  return value as Record<string, unknown>;
}

/**
 * Google's OpenID Connect code flow (with PKCE), without an SDK. The ID token
 * comes straight from Google over TLS in reply to our client secret, so OpenID
 * Connect Core 3.1.3.7 lets TLS stand in for checking its signature; never
 * pass `identify` a token that came from a browser or an app: that is what
 * `verifyIdToken` is for, which does check the signature.
 * Errors never hold Google's reply (it can contain tokens).
 */
export function createGoogleSignIn(
  config: GoogleConfig,
  deps: { fetch?: typeof fetch; now?: () => number } = {},
): GoogleSignIn {
  const request = deps.fetch ?? fetch;
  const now = deps.now ?? (() => Date.now());

  /** Null unless the claims are Google's, current and for our client. */
  function identityOf(claims: Record<string, unknown>): GoogleIdentity | null {
    if (
      !issuers.has(String(claims.iss)) ||
      claims.aud !== config.clientId ||
      typeof claims.exp !== "number" ||
      claims.exp + clockSkewSeconds <= now() / 1000 ||
      typeof claims.sub !== "string" ||
      claims.sub.length < 1 ||
      claims.sub.length > 255
    ) {
      return null;
    }
    return {
      subject: claims.sub,
      email: typeof claims.email === "string" ? claims.email : null,
    };
  }

  let keys = new Map<string, KeyObject>();
  let keysFetchedAt = -Infinity;
  let keysFreshUntil = -Infinity;
  let fetching: Promise<void> | null = null;

  async function fetchKeys(): Promise<void> {
    const response = await request(keysEndpoint, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      throw new Error(`Google's keys failed with HTTP ${response.status}`);
    }
    const body = (await response.json()) as {
      keys: (JsonWebKey & { kid?: string })[];
    };
    keys = new Map(
      body.keys
        .filter((key) => key.kty === "RSA" && key.kid)
        .map((key) => [key.kid!, createPublicKey({ key, format: "jwk" })]),
    );
    const maxAge = /max-age=(\d+)/.exec(
      response.headers.get("cache-control") ?? "",
    );
    keysFetchedAt = now();
    keysFreshUntil =
      keysFetchedAt + (maxAge ? Number(maxAge[1]) * 1000 : defaultKeysMs);
  }

  async function keyFor(kid: string): Promise<KeyObject | undefined> {
    const stale = now() >= keysFreshUntil;
    const unknown = !keys.has(kid) && now() >= keysFetchedAt + minKeysRefreshMs;
    if (stale || unknown) {
      fetching ??= fetchKeys().finally(() => {
        fetching = null;
      });
      await fetching;
    }
    return keys.get(kid);
  }

  return {
    clientId: config.clientId,

    authorizeUrl({ redirectUri, state, nonce, codeVerifier }) {
      const query = new URLSearchParams({
        client_id: config.clientId,
        redirect_uri: redirectUri,
        response_type: "code",
        scope: "openid email",
        state,
        nonce,
        code_challenge: createHash("sha256")
          .update(codeVerifier)
          .digest("base64url"),
        code_challenge_method: "S256",
        prompt: "select_account",
      });
      return `${authorizeEndpoint}?${query}`;
    },

    async identify({ code, redirectUri, nonce, codeVerifier }) {
      const response = await request(tokenEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          client_id: config.clientId,
          client_secret: config.clientSecret,
          code,
          redirect_uri: redirectUri,
          code_verifier: codeVerifier,
        }).toString(),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) {
        throw new Error(`Google sign-in failed with HTTP ${response.status}`);
      }
      const { id_token } = (await response.json()) as { id_token?: unknown };
      let claims: Record<string, unknown>;
      try {
        claims = decodePart(String(id_token).split(".")[1]);
      } catch {
        throw new Error("Google sent an unreadable ID token");
      }
      const identity = claims.nonce === nonce ? identityOf(claims) : null;
      if (!identity) {
        throw new Error("Google sent an ID token that is not for this sign-in");
      }
      return identity;
    },

    async verifyIdToken(idToken) {
      const parts = idToken.split(".");
      let header: Record<string, unknown>;
      let claims: Record<string, unknown>;
      try {
        header = decodePart(parts[0]);
        claims = decodePart(parts[1]);
      } catch {
        throw new GoogleTokenError("Unreadable ID token");
      }
      const identity = identityOf(claims);
      // Only RS256: the token must not choose how it is checked.
      if (
        parts.length !== 3 ||
        header.alg !== "RS256" ||
        typeof header.kid !== "string" ||
        !identity
      ) {
        throw new GoogleTokenError("ID token is not for this hub");
      }
      const key = await keyFor(header.kid);
      if (
        !key ||
        !verify(
          "RSA-SHA256",
          Buffer.from(`${parts[0]}.${parts[1]}`),
          key,
          Buffer.from(parts[2]!, "base64url"),
        )
      ) {
        throw new GoogleTokenError("ID token has a bad signature");
      }
      return identity;
    },
  };
}
