import { origin } from "../docs/parts";
import type { Idea, Tier } from "./types";

export type { Idea, Tier } from "./types";

export const tiers: Record<Tier, string> = {
  quick: "10 minutes",
  weekend: "A weekend",
  ambitious: "Ambitious",
};

/** Every folder with an idea.ts is an idea; there is no list to keep. */
const found = import.meta.glob<Idea>("./*/idea.ts", {
  eager: true,
  import: "default",
});

export const ideas: Idea[] = Object.values(found).sort(
  (a, b) => a.order - b.order,
);

export const intro = `You are helping me build a small project on Linkwell, a message hub with a REST API at ${origin}/api/v1.
First read ${origin}/llms.txt: it is the full API reference. I already have a device token; it is in the HUB_TOKEN environment variable. Never print it, log it or hard-code it.
I created the channels myself and assigned them to my device; find them with GET /devices/me/channels.
Message lists always come newest first, also with after=<cursor>. Handle a page from its last entry to its first, and remember the highest cursor.`;

export const encryption = `Encryption: I want end-to-end encryption. Encrypt every message on the client before sending it and decrypt after reading, with AES-256-GCM and a key that only my own devices hold (environment variable CHAT_KEY). Linkwell must never see the key or the plaintext. The recipe is at ${origin}/docs/api#encryption. Never send the key through a channel.`;

/** The full prompt for one idea, optionally with the encryption paragraph. */
export function buildPrompt(idea: Idea, withEncryption = false): string {
  const stop = /[.!?]$/.test(idea.title) ? "" : ".";
  return `${intro}\n\nProject: ${idea.title}${stop} ${idea.task}${withEncryption ? `\n\n${encryption}` : ""}`;
}
