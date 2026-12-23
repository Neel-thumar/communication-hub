import { useEffect, useState } from "react";
import type { DevicePreset } from "../lib/presets";
import { pairingLink } from "../lib/presets";
import { useApi } from "../lib/auth";
import { CopyButton } from "./CopyButton";
import { QrCode } from "./QrCode";
import { errorMessage } from "./dialogs";
import { Button, ErrorBanner } from "./ui";

function minutesLeft(expiresAt: string, now: number): number {
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now) / 60_000));
}

/**
 * Makes a short one-time code for a device and shows it with the link that
 * uses it. The code is shown once; it expires in about ten minutes.
 */
export function PairingBox({
  deviceId,
  preset,
}: {
  deviceId: string;
  preset: DevicePreset;
}) {
  const api = useApi();
  const [made, setMade] = useState<{ code: string; expiresAt: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!made) return;
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, [made]);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      setMade(
        await api.createPairingCode(deviceId, {
          scopes: preset.scopes,
          ttlDays: preset.ttlDays,
        }),
      );
      setNow(Date.now());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  // A program needs the code itself; opening the chat page would spend it.
  const forProgram = preset.id === "script" || preset.id === "server";
  const left = made ? minutesLeft(made.expiresAt, now) : 0;
  return (
    <div className="space-y-3">
      {error && <ErrorBanner message={error} />}
      {made ? (
        <div className="rounded-lg bg-amber-50 p-4 ring-1 ring-amber-200">
          <p className="text-sm font-medium text-amber-900">
            {left > 0
              ? `Use this code within ${left} minute${left === 1 ? "" : "s"}. It works once.`
              : "This code has expired. Make a new one."}
          </p>
          <p
            aria-label="Pairing code"
            className="my-3 text-center font-mono text-3xl font-semibold tracking-widest text-slate-900"
          >
            {made.code}
          </p>
          <div className="my-3 flex justify-center">
            <QrCode
              value={pairingLink(made.code)}
              label="QR code that opens the pairing link"
            />
          </div>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-amber-900">
            {forProgram ? (
              <>
                <li>
                  Copy the code. Your program swaps it for a token:{" "}
                  <a href="/docs#step-2" className="font-medium underline">
                    see how
                  </a>
                  .
                </li>
                <li>
                  Don’t scan the QR code or open the link: that uses up the
                  code.
                </li>
              </>
            ) : (
              <>
                <li>
                  On the device, scan the QR code, or open the chat page (link
                  below) and type the code.
                </li>
                <li>That is all. No key to copy or paste.</li>
              </>
            )}
          </ol>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input
              readOnly
              aria-label="Link that uses the code"
              value={pairingLink(made.code)}
              onFocus={(e) => e.currentTarget.select()}
              className="min-w-0 flex-1 rounded-lg bg-white px-3 py-2 font-mono text-xs text-slate-900 ring-1 ring-slate-300"
            />
            <CopyButton value={made.code} label="Copy code" size="md" />
            <CopyButton
              value={pairingLink(made.code)}
              label="Copy link"
              size="md"
            />
          </div>
        </div>
      ) : (
        <p className="text-sm text-slate-600">
          A code is a short one-time password for this device. It replaces
          copying a long key.
        </p>
      )}
      <Button variant="primary" loading={busy} onClick={create}>
        {made ? "Make a new code" : "Make a code"}
      </Button>
    </div>
  );
}
