import type { ErrorResponse, MessageListResponse } from "@hub/contracts";
import { describe, expect, it } from "vitest";
import { PretendHub } from "./hub";

/** Field names and texts as recorded from a real hub on 2026-12-23. */
const messageKeys =
  "id channelId senderDeviceId type payload createdAt cursor replyTo";
const channelKeys =
  "id type name status retentionCount maxPayloadBytes encrypted keyId createdAt readOnly";
const keys = (value: unknown) => Object.keys(value as object).join(" ");

function setup() {
  const hub = new PretendHub();
  const path = `/channels/${hub.channel.id}/messages`;
  const post = (body: unknown, token: string | undefined = hub.agent.token) =>
    hub.request({ method: "POST", path, body, ...(token && { token }) });
  const send = (text: string) => post({ payload: { text } });
  const get = (query = "", token = hub.agent.token) =>
    hub.request({ method: "GET", path: path + query, token });
  return { hub, post, send, get };
}

describe("the pretend hub", () => {
  it("stores and answers like the real one", () => {
    const { send } = setup();
    const { status, body } = send("  About to delete 40 old backups. OK?  ");
    expect(status).toBe(201);
    expect(keys(body)).toBe(messageKeys);
    expect(body).toMatchObject({
      type: "chat.message",
      payload: { text: "About to delete 40 old backups. OK?" },
      replyTo: null,
    });
  });

  it("lists newest first, also with `after`, and then gives the oldest new ones", () => {
    const { send, get } = setup();
    const first = send("one").body as { cursor: string };
    ["two", "three", "four"].forEach(send);
    const read = (query: string) => {
      const page = get(query).body as MessageListResponse;
      return [
        page.messages.map((m) => (m.payload as { text: string }).text).join(),
        page.nextCursor,
      ];
    };
    const at = Number(first.cursor);
    expect(read(`?after=${at}`)).toEqual(["four,three,two", null]);
    expect(read(`?after=${at}&limit=2`)).toEqual(["three,two", null]);
    expect(read("?limit=2")).toEqual(["four,three", String(at + 2)]);
    expect(read(`?before=${at + 2}`)).toEqual(["two,one", null]);
    expect(keys(get().body)).toBe("messages nextCursor readers devices");
  });

  it("keeps only the newest messages of a channel", () => {
    const { hub, send } = setup();
    for (let i = 0; i < 35; i += 1) send(`message ${i}`);
    expect(hub.stored).toHaveLength(30);
  });

  it("lists the device's channels", () => {
    const { hub } = setup();
    const answer = hub.request({
      method: "GET",
      path: "/devices/me/channels",
      token: hub.agent.token,
    });
    const body = answer.body as { channels: unknown[] };
    expect(keys(body)).toBe("device scopes expiresAt channels");
    expect(keys(body.channels[0])).toBe(channelKeys);
  });

  it("refuses with the real codes and texts", () => {
    const { hub, post, get } = setup();
    const error = (answer: { status: number; body: unknown }) => {
      const { code, message, requestId } = (answer.body as ErrorResponse).error;
      expect(requestId).toMatch(/^req-/);
      return [answer.status, code, message];
    };
    const good = { payload: { text: "x" } };
    expect(error(post({ text: "x" }))).toEqual([
      400,
      "bad_request",
      "Bad request.",
    ]);
    expect(error(post({ payload: { text: "x", a: 1 } }))).toEqual([
      400,
      "bad_request",
      'A chat message must be exactly {"text": "..."}.',
    ]);
    expect(error(post({ payload: { text: "  " } }))).toEqual([
      400,
      "bad_request",
      "Chat text must contain 1 to 2000 characters without control characters.",
    ]);
    expect(error(post(good, "hubt_wrong"))).toEqual([
      401,
      "unauthorized",
      "Authentication required.",
    ]);
    expect(error(get("?limit=101"))).toEqual([
      400,
      "bad_request",
      "Limit must be a whole number from 1 to 100.",
    ]);
    expect(error(get("?after=1&before=2"))).toEqual([
      400,
      "bad_request",
      "Use either before or after, not both.",
    ]);
    expect(error(post({ ...good, replyTo: hub.channel.id }))).toEqual([
      400,
      "bad_request",
      "replyTo must be a message in this channel.",
    ]);
    hub.assignAgent(false);
    expect(error(post(good))).toEqual([404, "not_found", "Channel not found."]);
    hub.agent.scopes = ["channel:read"];
    expect(error(post(good))).toEqual([
      403,
      "forbidden",
      "The credential lacks the required scope.",
    ]);
  });
});
