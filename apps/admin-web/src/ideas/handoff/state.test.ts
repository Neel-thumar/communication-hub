import { describe, expect, test } from "vitest";
import {
  decryptText,
  encryptText,
  envelopeKeyId,
  generateKey,
  keyIdOf,
} from "../../lib/crypto";
import {
  begin,
  clerk,
  deliver,
  improve,
  type Action,
  type Key,
  type Post,
} from "./post-state";

const make = async (): Promise<Key> => {
  const key = generateKey();
  return { key, kid: await keyIdOf(key) };
};
const send = (
  payload: string,
  kind: "own" | "key" = "own",
  now = true,
): Action => ({
  type: "send",
  kind,
  payload,
  bytes: payload.length,
  kid: envelopeKeyId(payload),
  at: "12:00",
  now,
});
const sealed = (key: Key, text = "hello") => encryptText(key.key, text);

describe("tube post", () => {
  test("an open letter is read on the way", async () => {
    const p = deliver(begin(await make()), send("hello"));
    expect(p.letters[0]!.place).toBe("pi");
    expect(clerk(p, "hello").text).toContain("hello");
  });

  test("a sealed one needs the key at the other end", async () => {
    const key = await make();
    let p = deliver(begin(key), send(await sealed(key)));
    expect(p.caption).toContain("can’t open");
    expect(clerk(p, null).mood).toBe("puzzled");
    p = deliver(p, { type: "lower", now: true });
    expect(p.piKey).toEqual(key);
    expect(await decryptText(p.piKey!.key, p.letters[0]!.onward)).toBe("hello");
  });

  test("an improved seal is refused, an improved open letter is not", async () => {
    const key = await make();
    for (const text of ["x", "hello", "a longer one, with some words in it"]) {
      const p = deliver(begin(key), send(await sealed(key, text)));
      const better = improve(p.letters[0]!);
      expect(better).not.toBe(p.letters[0]!.payload);
      expect(await decryptText(key.key, better)).toBeNull();
    }
    const p = deliver(deliver(begin(key), send("hello")), {
      type: "improve",
      now: true,
    });
    expect(p.letters[0]!.onward).toContain("P.S.");
    expect(p.caption).toContain("can’t tell");
  });

  test("sending the key through the tube gives it to the clerk", async () => {
    const key = await make();
    const old = await sealed(key);
    let p = deliver(begin(key), send(old));
    p = deliver(p, send(key.key, "key"));
    expect(p.clerkKeys).toEqual([key]);
    expect(p.piKey).toEqual(key);
    expect(deliver(p, send(old)).caption).toContain("he read it too");
    // In its own box it helps nobody.
    let q = deliver(begin(key), send(await sealed(key, key.key), "key"));
    expect(q.clerkKeys).toHaveLength(0);
    expect(q.piKey).toBeNull();
    // A new key locks him out again.
    const next = await make();
    q = deliver(p, { type: "newKey", key: next });
    expect(q.clerkKeys.some((k) => k.kid === next.kid)).toBe(false);
    q = deliver(q, send(await sealed(next)));
    expect(q.caption).toContain("wrong one");
  });

  test("sealed post only: open letters come back and are not kept", async () => {
    const key = await make();
    let p = deliver(begin(key), { type: "sealedOnly" });
    p = deliver(p, send("hello"));
    expect(p.letters).toHaveLength(0);
    expect(p.refused).toBe(true);
    p = deliver(p, send(await sealed(key)));
    expect(p.letters).toHaveLength(1);
  });

  test("the same words twice: same size, different letter", async () => {
    const key = await make();
    const [a, b] = [await sealed(key), await sealed(key)];
    expect(a).not.toBe(b);
    const p = deliver(deliver(begin(key), send(a)), send(b));
    expect(clerk(p, null).text).toContain("Same weight");
  });

  test("random clicking always ends somewhere", async () => {
    const keys = [await make(), await make()];
    const mail = [
      "hello",
      keys[0]!.key,
      await sealed(keys[0]!),
      await sealed(keys[1]!),
    ];
    let seed = 9;
    const pick = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    let p: Post = begin(keys[0]!);
    for (let i = 0; i < 6000; i++) {
      const now = pick(3) === 0;
      const text = mail[pick(4)]!;
      const actions: Action[] = [
        { type: "step" },
        { type: "step" },
        { type: "landed" },
        send(text, text === p.key.key ? "key" : "own", now),
        { type: "lower", now },
        { type: "improve", now },
        { type: "sealedOnly" },
        { type: "newKey", key: keys[pick(2)]! },
        { type: "empty" },
        pick(5) ? { type: "step" } : { type: "clear" },
      ];
      p = deliver(p, actions[pick(actions.length)]!);
      const fine =
        p.caption !== "" &&
        p.letters.length <= 5 &&
        new Set(p.letters.map((l) => l.id)).size === p.letters.length &&
        clerk(p, null).text !== "";
      if (!fine) expect(p).toBe("proper post");
    }
    for (let i = 0; i < 4; i++) p = deliver(p, { type: "step" });
    expect(p.flight).toBeNull();
  });
});
