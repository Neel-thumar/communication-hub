import { useState, type FormEvent } from "react";
import { ChatApiError, type ChatApi } from "./chatApi";
import type { DeviceSession } from "./model";
import type { DeviceSessionResponse } from "@hub/contracts";
import { Button, Field, inputClass } from "./ui";

export function sessionFrom(
  response: DeviceSessionResponse,
  token: string,
): DeviceSession {
  return {
    deviceId: response.device.id,
    deviceName: response.device.name,
    token,
    scopes: response.scopes,
    expiresAt: response.expiresAt,
  };
}

/** Device sign-in: the device's name plus one of its tokens. */
export function LoginScreen({
  api,
  notice,
  onSignedIn,
}: {
  api: ChatApi;
  notice: string | null;
  onSignedIn: (session: DeviceSession, response: DeviceSessionResponse) => void;
}) {
  const [deviceName, setDeviceName] = useState("");
  const [token, setToken] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const secret = token.trim();
    if (!deviceName.trim() || !secret) {
      return setError("Enter the device name and its token.");
    }
    setBusy(true);
    setError(null);
    try {
      const response = await api.deviceLogin(deviceName.trim(), secret);
      onSignedIn(sessionFrom(response, secret), response);
    } catch (e) {
      setBusy(false);
      if (e instanceof ChatApiError && e.kind === "auth") {
        setError("That device name and token don't match.");
      } else {
        setError(e instanceof ChatApiError ? e.message : "Couldn't sign in.");
      }
    }
  }

  return (
    <div className="cc-wall cc-wall-aurora grid h-full place-items-center overflow-y-auto p-4">
      <form
        onSubmit={submit}
        className="cc-sheet w-full max-w-md space-y-5 rounded-3xl border border-[var(--cc-border)] bg-[var(--cc-panel)] p-6 shadow-2xl sm:p-8"
      >
        <div className="text-center">
          <div className="mx-auto grid size-16 place-items-center rounded-2xl bg-[var(--cc-accent)] text-3xl shadow-lg">
            💬
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight">
            Linkwell Chat
          </h1>
          <p className="mt-1 text-sm text-[var(--cc-muted)]">
            Sign in as your device to see all of its chats.
          </p>
        </div>

        {notice && (
          <p
            role="status"
            className="rounded-xl bg-amber-500/15 px-3 py-2 text-sm text-amber-700 dark:text-amber-300"
          >
            {notice}
          </p>
        )}

        <Field label="Device name">
          <input
            className={inputClass}
            autoFocus
            autoComplete="username"
            value={deviceName}
            onChange={(e) => setDeviceName(e.target.value)}
            placeholder="e.g. Kitchen Pi"
          />
        </Field>
        <Field label="Device token">
          <div className="relative">
            <input
              className={`${inputClass} pr-16 font-mono`}
              type={show ? "text" : "password"}
              autoComplete="current-password"
              spellCheck={false}
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="hubt_…"
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              className="absolute top-1/2 right-3 -translate-y-1/2 text-xs font-medium text-[var(--cc-muted)] hover:text-[var(--cc-text)]"
            >
              {show ? "Hide" : "Show"}
            </button>
          </div>
        </Field>

        {error && (
          <p
            role="alert"
            className="rounded-xl bg-rose-500/10 px-3 py-2 text-sm text-rose-600"
          >
            {error}
          </p>
        )}

        <Button type="submit" disabled={busy} className="w-full py-3">
          {busy ? "Signing in…" : "Sign in"}
        </Button>

        <p className="text-center text-sm text-[var(--cc-muted)]">
          Only have a token and a chat ID?{" "}
          <a
            href="/commut-chat/new"
            className="font-medium text-[var(--cc-accent)] hover:underline"
          >
            Join without signing in
          </a>
        </p>
      </form>
    </div>
  );
}
