import { createHash } from "node:crypto";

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

export interface GoogleSignIn {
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
}

const authorizeEndpoint = "https://accounts.google.com/o/oauth2/v2/auth";
const tokenEndpoint = "https://oauth2.googleapis.com/token";
const issuers = new Set(["https://accounts.google.com", "accounts.google.com"]);
const timeoutMs = 10_000;
const clockSkewSeconds = 60;

/**
 * Google's OpenID Connect code flow (with PKCE), without an SDK. The ID token
 * comes straight from Google over TLS in reply to our client secret, so OpenID
 * Connect Core 3.1.3.7 lets TLS stand in for checking its signature; never
 * pass this code a token that came from a browser or an app.
 * Errors never hold Google's reply (it can contain tokens).
 */
export function createGoogleSignIn(
  config: GoogleConfig,
  deps: { fetch?: typeof fetch; now?: () => number } = {},
): GoogleSignIn {
  const request = deps.fetch ?? fetch;
  const now = deps.now ?? (() => Date.now());

  return {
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
      let claims: Record<string, unknown> | null;
      try {
        claims = JSON.parse(
          Buffer.from(String(id_token).split(".")[1]!, "base64url").toString(),
        ) as Record<string, unknown> | null;
      } catch {
        throw new Error("Google sent an unreadable ID token");
      }
      if (
        !claims ||
        !issuers.has(String(claims.iss)) ||
        claims.aud !== config.clientId ||
        claims.nonce !== nonce ||
        typeof claims.exp !== "number" ||
        claims.exp + clockSkewSeconds <= now() / 1000 ||
        typeof claims.sub !== "string" ||
        claims.sub.length < 1 ||
        claims.sub.length > 255
      ) {
        throw new Error("Google sent an ID token that is not for this sign-in");
      }
      return {
        subject: claims.sub,
        email: typeof claims.email === "string" ? claims.email : null,
      };
    },
  };
}
