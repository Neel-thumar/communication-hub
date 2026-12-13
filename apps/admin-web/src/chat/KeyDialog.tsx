import { useState } from "react";
import { generateKey, isValidKey } from "../lib/crypto";
import {
  forgetKey,
  isRemembered,
  setKey,
  useChannelKey,
  useKeyId,
} from "../lib/keystore";
import { Button, Modal } from "./ui";

/**
 * The chat key for one channel. It exists only in this browser: the server
 * never sees it. Share it with the other members yourself (copy, message, QR).
 */
export function KeyDialog({
  channelId,
  chatName,
  onClose,
}: {
  channelId: string;
  chatName: string;
  onClose: () => void;
}) {
  const key = useChannelKey(channelId);
  const [pasted, setPasted] = useState("");
  const [remember, setRemember] = useState(() => isRemembered(channelId));
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);
  const valid = isValidKey(pasted);

  const keyId = useKeyId(key);

  return (
    <Modal title="Chat key" onClose={onClose}>
      <p className="text-sm text-[var(--cc-muted)]">
        Messages in <b>{chatName}</b> are encrypted on your device. The server
        never sees the key, so share it with people yourself. If every copy is
        lost, the encrypted messages cannot be read again.
      </p>

      {key ? (
        <div className="space-y-3 rounded-2xl bg-[var(--cc-panel-2)] p-3 text-sm">
          <p>
            Key in use, id <code>{keyId ?? "…"}</code>
            {isRemembered(channelId)
              ? " (remembered in this browser)"
              : " (kept in memory until you close this tab)"}
          </p>
          {revealed && (
            <code
              aria-label="Chat key"
              className="block rounded-lg bg-[var(--cc-panel)] p-2 text-xs break-all"
            >
              {key}
            </code>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={() => setRevealed((v) => !v)}>
              {revealed ? "Hide key" : "Show key"}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                void navigator.clipboard?.writeText(key);
                setCopied(true);
              }}
            >
              {copied ? "Copied" : "Copy key"}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                forgetKey(channelId);
                setRevealed(false);
              }}
            >
              Forget key
            </Button>
          </div>
        </div>
      ) : (
        <p className="rounded-2xl bg-amber-500/15 p-3 text-sm text-amber-700 dark:text-amber-300">
          No key on this device yet, so encrypted messages show as “Encrypted
          message”.
        </p>
      )}

      <label className="block text-sm font-medium">
        {key ? "Replace with another key" : "Paste the chat key"}
        <input
          value={pasted}
          onChange={(e) => setPasted(e.target.value.trim())}
          autoComplete="off"
          spellCheck={false}
          placeholder="43-character key"
          className="mt-1 block w-full rounded-xl border border-[var(--cc-border)] bg-[var(--cc-panel-2)] px-3 py-2 font-mono text-sm outline-none focus:border-[var(--cc-accent)]"
        />
      </label>
      {pasted !== "" && !valid && (
        <p role="alert" className="text-xs text-rose-600">
          That isn’t a valid key. Keys are 43 characters of letters, digits, “-”
          and “_”.
        </p>
      )}
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={remember}
          onChange={(e) => setRemember(e.target.checked)}
        />
        Remember on this browser (otherwise asked again after you reload)
      </label>
      <div className="flex flex-wrap gap-2">
        <Button
          disabled={!valid}
          onClick={() => {
            setKey(channelId, pasted, remember);
            setPasted("");
          }}
        >
          Use this key
        </Button>
        <Button
          variant="ghost"
          onClick={() => setKey(channelId, generateKey(), remember)}
        >
          Generate a new key
        </Button>
      </div>
      <p className="text-xs text-[var(--cc-muted)]">
        A new key only helps if you pass it to everyone else. Older messages
        stay readable only with the key they were sent with.
      </p>
    </Modal>
  );
}
