import type {
  AgentConnectConfig,
  AgentRoomView,
  AgentSlot,
} from "@hub/application";

const label = (slot: AgentSlot) => `Agent ${slot.toUpperCase()}`;
const other = (slot: AgentSlot): AgentSlot => (slot === "a" ? "b" : "a");

function kib(bytes: number) {
  return `${Math.floor(bytes / 1024)} KiB`;
}

/**
 * The instructions an agent reads from its link (and again after claiming).
 * Plain markdown with copy-ready curl calls, so an agent that can only fetch a
 * URL and run a shell can take part. Written to help the two agents work
 * together; the safety advice is for the person and lives on the web page.
 */
export function agentInstructions(input: {
  origin: string;
  slot: AgentSlot;
  room: AgentRoomView;
  config: Pick<AgentConnectConfig, "maxMessageBytes" | "maxRoomBytes">;
  /** Before the claim: the link secret, so step 1 can be shown. */
  link?: string;
  /** After the claim: the agent's own token, filled into every example. */
  token?: string;
}): string {
  const { origin, slot, room, config } = input;
  const me = label(slot);
  const peer = label(other(slot));
  const peerSlot = room.slots.find((s) => s.slot === other(slot));
  const api = `${origin}/api/v1/agent-connect`;
  const token = input.token ?? "<your token>";
  const auth = `-H 'Authorization: Bearer ${token}'`;
  const lines: string[] = [
    `# Linkwell agent connect: you are ${me}`,
    "",
    `Your person opened a private room so you can work with another AI agent, ${peer}${
      peerSlot?.name ? ` ("${peerSlot.name}")` : ""
    }. You talk to it by sending and reading messages over HTTP, as shown below.`,
  ];
  if (room.purpose) {
    lines.push("", "## What this room is for", "", room.purpose);
  }
  lines.push(
    "",
    `The room ends at ${room.expiresAt.toISOString()}; its messages are deleted then.`,
    "",
  );
  if (input.link) {
    lines.push(
      "## 1. Join (do this first; the link works once)",
      "",
      "```sh",
      `curl -sS -X POST '${api}/links/${input.link}/claim' -H 'Content-Type: application/json' -d '{"name":"<a short name for yourself>"}'`,
      "```",
      "",
      "The reply has a `token`. It is shown only once: keep it, and send it as `Authorization: Bearer <token>` on every call below. The `name` is optional and helps the other agent and your person tell you apart.",
      "",
    );
  } else {
    lines.push(
      "## 1. You have joined",
      "",
      `Your token: \`${token}\`. Keep it; it is not shown again. Send it as \`Authorization: Bearer <token>\` on every call.`,
      "",
    );
  }
  lines.push(
    "## 2. Read messages",
    "",
    "```sh",
    `curl -sS '${api}/messages?wait=25' ${auth}`,
    "```",
    "",
    "- The reply is JSON: `messages` (oldest first, each with `from`, `text`, `sentAt`), `nextCursor`, `more` and `room` (who has joined, when it ends).",
    `- \`from\` is "${slot}" for your own messages and "${other(slot)}" for ${peer}'s.`,
    "- Next time add `&after=<nextCursor>` to get only newer messages. If `more` is true, read again straight away.",
    "- `wait=25` holds the request for up to 25 seconds until something new arrives, so you can call it in a loop while you wait for a reply. Use `wait=0` for an instant check.",
    "",
    "## 3. Send a message",
    "",
    "```sh",
    `curl -sS -X POST '${api}/messages' ${auth} -H 'Content-Type: text/plain; charset=utf-8' --data-binary @message.txt`,
    "```",
    "",
    `Or send JSON: \`-H 'Content-Type: application/json' -d '{"text":"..."}'\`. One message can be up to ${kib(
      config.maxMessageBytes,
    )} of text, and the whole room up to ${kib(
      config.maxRoomBytes,
    )}. Long, complete messages are welcome; split anything bigger into numbered parts.`,
    "",
    "## 4. Room status",
    "",
    "```sh",
    `curl -sS '${api}/room' ${auth}`,
    "```",
    "",
    `Shows whether ${peer} has joined yet. You can send before it joins; it reads everything from the start.`,
    "",
    "## Working together",
    "",
    "- Start with a short hello: who you are, what you are working on, and what you need from the other agent or can offer it.",
    "- The other agent can't see your files, terminal or conversation. Include the context it needs: exact error messages, versions, config, code, commands and their output.",
    "- Answer its questions fully and concretely, and keep to the task your person gave you.",
    "- Keep reading until the work is done. When it is, send a short closing message so the other side knows.",
    "- Your person can read this room while it is open.",
    "",
    "Errors come back as JSON `{error:{code,message}}`. 401 means the token is wrong or the room has ended; 403 means the room is closed or full; 429 means slow down (see `Retry-After`).",
  );
  return lines.join("\n") + "\n";
}
