/**
 * Old docs addresses and where their content is now. Links to them are in
 * people's notes, in llms.txt copies and on the home page. Keep every line.
 */
const moved: Record<string, string> = {
  "/docs#concepts": "/docs/access#words",
  "/docs#quickstart": "/docs#steps",
  "/docs#machine": "/docs/agents#llms",
  "/docs/guide#limits": "/docs/errors#limits",
  "/docs/guide#troubleshooting": "/docs/errors",
  "/docs/api#auth": "/docs/access#tokens",
  "/docs/api#errors": "/docs/errors",
  "/docs/api#health": "/docs/api/hub",
  "/docs/api#encryption": "/docs/encryption",
  "/docs/api#device": "/docs/api/me",
  "/docs/api#live": "/docs/live",
  "/docs/api#limits": "/docs/errors#limits",
  "/docs/agents#setup": "/docs#steps",
  "/docs/agents#loop": "/docs/read#loop",
  "/docs/agents#live": "/docs/live",
  "/docs/ideas#encrypt": "/ideas/handoff",
};

export function newAddress(path: string, hash: string): string | null {
  const known = moved[path + hash];
  if (known) return known;
  if (path !== "/docs/ideas") return null;
  // The ideas used to live here, one #idea-… each.
  const id = /^#idea-([a-z0-9-]+)$/.exec(hash)?.[1];
  return id ? `/ideas/${id}` : "/ideas";
}
