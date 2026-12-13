import { useEffect, useRef, useState, type FormEvent } from "react";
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

/**
 * A guest arrives from /join with `#name=..&token=..`. The fragment never
 * reaches a server; read it once and clear it from the address bar and history.
 */
function takeHandoff(): { name: string; token: string; pair: string } {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const name = params.get("name") ?? "";
  const token = params.get("token") ?? "";
  // `#pair=ABCD-EFGH` comes from the console's "Connect" dialog.
  const pair = params.get("pair") ?? "";
  if (window.location.hash) {
    window.history.replaceState(
      null,
      "",
      window.location.pathname + window.location.search,
    );
  }
  return { name, token, pair };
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
  const [handoff] = useState(takeHandoff);
  const [deviceName, setDeviceName] = useState(handoff.name);
  const [token, setToken] = useState(handoff.token);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [code, setCode] = useState(handoff.pair);
  const [pairing, setPairing] = useState(false);

  async function connectWithCode(value: string) {
    setPairing(true);
    setError(null);
    try {
      const paired = await api.pair(value.trim());
      const response = await api.deviceLogin(paired.deviceName, paired.token);
      onSignedIn(sessionFrom(response, paired.token), response);
    } catch (e) {
      setPairing(false);
      setError(
        e instanceof ChatApiError && e.kind === "invalid"
          ? e.message
          : "Couldn't connect with that code. Check it and try again.",
      );
    }
  }

  // A link from the console connects at once.
  const auto = useRef(false);
  useEffect(() => {
    if (handoff.pair && !auto.current) {
      auto.current = true;
      void connectWithCode(handoff.pair);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

        <div className="space-y-2 rounded-2xl bg-[var(--cc-panel-2)] p-4">
          <Field label="Pairing code">
            <input
              className={`${inputClass} font-mono tracking-widest uppercase`}
              autoComplete="off"
              spellCheck={false}
              maxLength={9}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="ABCD-EFGH"
            />
          </Field>
          <Button
            type="button"
            disabled={pairing || busy || code.trim().length < 8}
            onClick={() => void connectWithCode(code)}
            className="w-full py-2.5"
          >
            {pairing ? "Connecting…" : "Connect with code"}
          </Button>
          <p className="text-xs text-[var(--cc-muted)]">
            Get a code from the console: Devices, then Connect.
          </p>
        </div>
        <p className="text-center text-xs text-[var(--cc-muted)]">
          or sign in with a device name and token
        </p>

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
          Have an account (admin or user)?{" "}
          <a
            href="/login"
            className="font-medium text-[var(--cc-accent)] hover:underline"
          >
            Sign in here
          </a>
          <br />
          Only have a token and a chat ID?{" "}
          <a
            href="/linkwell-chat/new"
            className="font-medium text-[var(--cc-accent)] hover:underline"
          >
            Join without signing in
          </a>
        </p>
      </form>
    </div>
  );
}
