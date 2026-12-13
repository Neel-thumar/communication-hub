import type { MessageDto } from "@hub/contracts";
import { useCallback, useEffect, useState } from "react";
import { decryptText, envelopeKeyId } from "../lib/crypto";
import { useChannelKey } from "../lib/keystore";
import { messageText } from "./model";

export type TextState = "plain" | "ok" | "locked" | "wrong" | "pending";

export interface ShownText {
  text: string;
  state: TextState;
}

interface Decrypted {
  key: string | null;
  /** Message id to plaintext, or null when this key cannot open it. */
  plain: ReadonlyMap<string, string | null>;
}

/**
 * What to show for each message. Plain messages pass through; encrypted ones
 * are decrypted in the browser with this channel's key, or show a placeholder
 * ("Encrypted message" without a key, a notice with the wrong key).
 */
export function useMessageTexts(
  channelId: string,
  messages: readonly MessageDto[],
) {
  const key = useChannelKey(channelId);
  const [done, setDone] = useState<Decrypted>({ key: null, plain: new Map() });

  useEffect(() => {
    if (!key) return;
    const known = done.key === key ? done.plain : new Map<string, never>();
    const todo = messages.filter(
      (m) => envelopeKeyId(messageText(m)) !== null && !known.has(m.id),
    );
    if (todo.length === 0) return;
    let cancelled = false;
    void (async () => {
      const added = new Map<string, string | null>();
      for (const m of todo) {
        added.set(m.id, await decryptText(key, messageText(m)));
      }
      if (cancelled) return;
      setDone((current) => ({
        key,
        plain: new Map([
          ...(current.key === key ? current.plain : []),
          ...added,
        ]),
      }));
    })();
    return () => {
      cancelled = true;
    };
  }, [key, messages, done]);

  const show = useCallback(
    (message: MessageDto): ShownText => {
      const raw = messageText(message);
      if (envelopeKeyId(raw) === null) return { text: raw, state: "plain" };
      if (!key) return { text: "Encrypted message", state: "locked" };
      const cached = done.key === key ? done.plain.get(message.id) : undefined;
      if (cached === undefined)
        return { text: "Decrypting…", state: "pending" };
      if (cached === null) {
        return { text: "Can't decrypt with this key", state: "wrong" };
      }
      return { text: cached, state: "ok" };
    },
    [key, done],
  );

  return { key, show };
}
