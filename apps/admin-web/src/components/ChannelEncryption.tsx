import { useState } from "react";
import type { ChannelDto } from "../api/client";
import { useApi } from "../lib/auth";
import { generateKey, isValidKey } from "../lib/crypto";
import {
  forgetKey,
  isRemembered,
  setKey,
  useChannelKey,
  useKeyId,
} from "../lib/keystore";
import { useToast } from "../lib/toast";
import { errorMessage } from "./dialogs";
import { Badge, Button, ErrorBanner, TextInput } from "./ui";

/**
 * Optional end-to-end encryption for one channel. The owner switches it on
 * here; the key is made and kept in this browser only and shared by hand. The
 * server never sees it and only checks that messages look encrypted.
 */
export function ChannelEncryption({
  channel,
  isOwner,
  onChanged,
}: {
  channel: ChannelDto;
  isOwner: boolean;
  onChanged: () => void;
}) {
  const api = useApi();
  const notify = useToast();
  const key = useChannelKey(channel.id);
  const [shown, setShown] = useState(false);
  const [pasted, setPasted] = useState("");
  const [remember, setRemember] = useState(() => isRemembered(channel.id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const keyId = useKeyId(key);

  async function toggle(next: boolean) {
    setBusy(true);
    setError(null);
    try {
      await api.updateChannel(channel.id, { encrypted: next });
      // Turning it on without a key would lock the owner out of their own chat.
      if (next && !key) setKey(channel.id, generateKey(), remember);
      notify(next ? "Encryption turned on." : "Encryption turned off.");
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Encryption" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold text-slate-900">Encryption</h3>
        <Badge tone={channel.encrypted ? "green" : "slate"}>
          {channel.encrypted ? "On" : "Off"}
        </Badge>
      </div>
      <p className="text-xs text-slate-500">
        Optional. Messages are encrypted in the browser with a key that only
        people you give it to have. The server cannot read them and only checks
        that they look encrypted. It still sees who sent a message, when, how
        large, and in which channel. A lost key means lost messages.
      </p>
      {error && <ErrorBanner message={error} />}

      {isOwner && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            loading={busy}
            onClick={() => void toggle(!channel.encrypted)}
          >
            {channel.encrypted ? "Turn encryption off" : "Turn encryption on"}
          </Button>
          <span className="text-xs text-slate-500">
            {channel.encrypted
              ? "Plain messages will be accepted again; earlier encrypted ones stay encrypted."
              : "From then on the hub only accepts encrypted messages. Earlier ones stay readable."}
          </span>
        </div>
      )}

      {(channel.encrypted || key) && (
        <div className="space-y-3 rounded-lg bg-slate-50 p-4">
          {key ? (
            <>
              <p className="text-sm">
                This browser holds the key (id <code>{keyId ?? "…"}</code>),{" "}
                {isRemembered(channel.id)
                  ? "remembered on this browser."
                  : "kept in memory until you close this tab."}
              </p>
              {shown && (
                <code
                  aria-label="Chat key"
                  className="block rounded bg-white p-2 text-xs break-all ring-1 ring-slate-200"
                >
                  {key}
                </code>
              )}
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => setShown((v) => !v)}>
                  {shown ? "Hide key" : "Show key"}
                </Button>
                <Button
                  onClick={() => {
                    void navigator.clipboard?.writeText(key);
                    notify("Key copied. Send it to members privately.");
                  }}
                >
                  Copy key
                </Button>
                <Button
                  variant="danger"
                  onClick={() => {
                    forgetKey(channel.id);
                    setShown(false);
                  }}
                >
                  Forget key
                </Button>
              </div>
            </>
          ) : (
            <p className="text-sm text-amber-700">
              This browser has no key for this channel yet. Paste the one you
              were given, or generate one if you are the first.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <TextInput
              aria-label="Paste chat key"
              placeholder="Paste a 43-character key"
              value={pasted}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => setPasted(e.target.value.trim())}
              className="max-w-xs font-mono"
            />
            <Button
              disabled={!isValidKey(pasted)}
              onClick={() => {
                setKey(channel.id, pasted, remember);
                setPasted("");
              }}
            >
              Use this key
            </Button>
            {!key && (
              <Button
                onClick={() => setKey(channel.id, generateKey(), remember)}
              >
                Generate a key
              </Button>
            )}
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-600">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
            />
            Remember keys on this browser
          </label>
        </div>
      )}
    </section>
  );
}
