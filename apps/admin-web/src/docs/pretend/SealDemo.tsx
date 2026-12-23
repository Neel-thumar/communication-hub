import { useEffect, useState } from "react";
import { decryptText, encryptText, generateKey } from "../../lib/crypto";
import { question } from "../examples";

/** Real encryption in the browser; the "hub" is only a box on the page. */
export function SealDemo() {
  const [key] = useState(generateKey);
  const [text, setText] = useState(question);
  const [hasKey, setHasKey] = useState(true);
  const [sealed, setSealed] = useState("");
  const [opened, setOpened] = useState<string | null>(null);
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    let stale = false;
    void (async () => {
      const envelope = await encryptText(key, text);
      const plain = await decryptText(key, envelope);
      if (stale) return;
      setSealed(envelope);
      setOpened(plain);
    })().catch(() => !stale && setBroken(true)); // needs https or localhost
    return () => {
      stale = true;
    };
  }, [key, text]);

  return (
    <section className="d-toy d-seal" aria-labelledby="seal-title">
      <p id="seal-title" className="d-try-title">
        <b>Write something.</b> The encryption is real; the hub is pretend, and
        nothing leaves this page.
      </p>
      <label className="d-seal-write">
        <span>You write</span>
        <textarea
          rows={2}
          maxLength={200}
          value={text}
          autoComplete="off"
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      <div className="d-seal-hub">
        <p>The hub stores</p>
        <code>
          {broken ? "This browser encrypts only on https pages." : sealed}
        </code>
        <span>
          It also knows that backup-agent sent it, when, and where. It can’t
          know what it says.
        </span>
      </div>
      <div className="d-seal-phone">
        <p>{hasKey ? "Your phone has the key" : "Your phone has no key"}</p>
        <p role="status">
          {hasKey ? <mark>{opened}</mark> : <i>Encrypted message</i>}
        </p>
        <button
          type="button"
          className="d-quiet"
          onClick={() => setHasKey(!hasKey)}
        >
          {hasKey ? "Take the key away" : "Give it the key"}
        </button>
      </div>
    </section>
  );
}
