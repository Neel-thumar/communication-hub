import assert from "node:assert/strict";
import { test } from "node:test";
import { parseClientFrame } from "../dist/index.js";

const ok = (value) => parseClientFrame(JSON.stringify(value));
const channelId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

test("accepts each valid frame type and keeps only known fields", () => {
  assert.deepEqual(ok({ version: 1, type: "ping", requestId: "p1" }), {
    ok: true,
    frame: { version: 1, type: "ping", requestId: "p1" },
  });
  assert.deepEqual(
    ok({ version: 1, type: "subscribe", requestId: "s.1:a-b_c", channelId })
      .frame,
    { version: 1, type: "subscribe", requestId: "s.1:a-b_c", channelId },
  );
  assert.equal(
    ok({
      version: 1,
      type: "subscribe",
      requestId: "s",
      channelId,
      after: "42",
    }).frame.after,
    "42",
  );
  assert.equal(
    ok({ version: 1, type: "unsubscribe", requestId: "u", channelId }).ok,
    true,
  );
  for (const payload of [{ text: "hi" }, [1], "s", 0, false, null]) {
    const result = ok({
      version: 1,
      type: "publish",
      requestId: "x",
      channelId,
      payload,
    });
    assert.equal(result.ok, true, JSON.stringify(payload));
    assert.deepEqual(result.frame.payload, payload);
  }
});

test("rejects malformed JSON and non-object frames without echoing input", () => {
  for (const text of ["", "{", "not json", "[]", "null", "42", '"str"']) {
    const result = parseClientFrame(text);
    assert.equal(result.ok, false, text);
    assert.equal(result.code, "bad_frame");
    assert.equal(result.requestId, undefined);
  }
});

test("reports an unsupported version or unknown type with the request ID", () => {
  const version = ok({ version: 2, type: "ping", requestId: "r1" });
  assert.equal(version.code, "unsupported_version");
  assert.equal(version.requestId, "r1");
  assert.equal(
    ok({ type: "ping", requestId: "r1" }).code,
    "unsupported_version",
  );

  const unknown = ok({ version: 1, type: "explode", requestId: "r2" });
  assert.equal(unknown.code, "unknown_type");
  assert.equal(unknown.requestId, "r2");
  assert.equal(
    ok({ version: 1, type: 5, requestId: "r2" }).code,
    "unknown_type",
  );
  assert.equal(
    ok({ version: 1, type: "constructor", requestId: "r2" }).code,
    "unknown_type",
  );
});

test("requires a well-formed request ID", () => {
  for (const requestId of [
    undefined,
    "",
    "a".repeat(65),
    "has space",
    "bad/char",
    7,
    null,
  ]) {
    const result = ok({ version: 1, type: "ping", requestId });
    assert.equal(result.ok, false, String(requestId));
    assert.equal(result.code, "bad_frame");
    assert.equal(result.requestId, undefined, "an invalid ID is never echoed");
  }
});

test("rejects unknown fields and bad field types", () => {
  const base = { version: 1, requestId: "r" };
  assert.equal(ok({ ...base, type: "ping", extra: 1 }).code, "bad_frame");
  assert.equal(
    ok({ ...base, type: "subscribe", channelId, payload: 1 }).code,
    "bad_frame",
  );
  assert.equal(ok({ ...base, type: "subscribe" }).code, "bad_frame");
  assert.equal(
    ok({ ...base, type: "subscribe", channelId: 5 }).code,
    "bad_frame",
  );
  assert.equal(
    ok({ ...base, type: "subscribe", channelId: "x".repeat(37) }).code,
    "bad_frame",
  );
  assert.equal(
    ok({ ...base, type: "subscribe", channelId, after: 5 }).code,
    "bad_frame",
  );
  assert.equal(
    ok({ ...base, type: "subscribe", channelId, after: "1".repeat(20) }).code,
    "bad_frame",
  );
  assert.equal(
    ok({ ...base, type: "unsubscribe", channelId, after: "1" }).code,
    "bad_frame",
  );
});

test("a publish must carry a payload", () => {
  const base = { version: 1, type: "publish", requestId: "r", channelId };
  assert.equal(ok(base).code, "bad_frame");
  assert.equal(
    parseClientFrame(
      '{"version":1,"type":"publish","requestId":"r","channelId":"' +
        channelId +
        '","payload":null}',
    ).ok,
    true,
    "null is a value; the channel decides whether it is acceptable",
  );
});

test("publish accepts an optional replyTo that must be a message id", () => {
  const id = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  const base = {
    version: 1,
    type: "publish",
    requestId: "r",
    channelId,
    payload: { text: "hi" },
  };
  assert.equal(ok({ ...base, replyTo: id }).frame.replyTo, id);
  assert.equal("replyTo" in ok(base).frame, false);
  for (const replyTo of ["nope", 5, null]) {
    assert.equal(ok({ ...base, replyTo }).code, "bad_frame");
  }
});
