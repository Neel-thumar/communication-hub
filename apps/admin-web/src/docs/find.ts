import { errorGroups, exampleOf, slugOf } from "./errors";
import { pages } from "./pages";
import { callGroups } from "./reference";
import { pathsOf, whoText } from "./reference/types";

export interface FindEntry {
  to: string;
  title: string;
  /** Where it is, or what it says. */
  about: string;
  words: string;
  /** Pages and their sections come before single calls and errors. */
  weight?: number;
}

const entries: readonly FindEntry[] = [
  ...pages.flatMap((page) => [
    {
      to: page.path,
      title: page.menu,
      about: page.about,
      weight: 18,
      words: `${page.title} ${page.words}`,
    },
    // The calls have their own entries, with their address.
    ...(page.path.startsWith("/docs/api") ? [] : page.sections).map(
      ([id, title, words = ""]) => ({
        to: `${page.path}#${id}`,
        title,
        about: `In: ${page.menu}`,
        weight: 20,
        words,
      }),
    ),
  ]),
  ...callGroups.flatMap((group) =>
    group.calls.map((call) => ({
      to: `/docs/api/${group.slug}#${call.id}`,
      title: `${call.method} ${pathsOf(call).join(", ")}`,
      about: `${call.does}. ${whoText[call.who].short}`,
      words: [...(call.body ?? []), ...(call.query ?? [])]
        .map((field) => field.name)
        .join(" "),
    })),
  ),
  ...errorGroups.flatMap((group) =>
    group.entries.map((entry) => ({
      to: `/docs/errors#${slugOf(group.status, entry.text)}`,
      title: `${group.status} ${exampleOf(entry.text)}`,
      about: entry.why,
      words: group.code,
    })),
  ),
];

const plain = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Every word must occur somewhere; hits in the title come first. If nothing
 * has them all, the entries with most of the words.
 */
export function find(
  query: string,
  from: readonly FindEntry[] = entries,
): FindEntry[] {
  const q = plain(messageIn(query));
  if (!q) return [];
  const hits = strict(q, from);
  return hits.length > 0 ? hits : loose(q, from);
}

/** A pasted answer of the hub: only its message counts. */
function messageIn(query: string): string {
  const quoted = /"message"\s*:\s*("(?:[^"\\]|\\.)*")/.exec(query)?.[1];
  if (!quoted) return query;
  try {
    return JSON.parse(quoted) as string;
  } catch {
    return query;
  }
}

/** Numbers in a text differ from case to case, so they don't count here. */
function loose(q: string, from: readonly FindEntry[]): FindEntry[] {
  const terms = q.split(" ").filter((term) => !/\d/.test(term));
  if (terms.length < 2) return [];
  return from
    .map((entry) => {
      const all = plain(`${entry.title} ${entry.about} ${entry.words}`);
      const found = terms.filter((term) => all.includes(term)).length;
      return { entry, share: found / terms.length };
    })
    .filter(({ share }) => share > 0.5)
    .sort((a, b) => b.share - a.share)
    .slice(0, 6)
    .map(({ entry }) => entry);
}

function strict(q: string, from: readonly FindEntry[]): FindEntry[] {
  const terms = q.split(" ");
  return from
    .map((entry) => {
      const title = plain(entry.title);
      const all = `${title} ${plain(entry.about)} ${plain(entry.words)}`;
      if (!terms.every((term) => all.includes(term))) return null;
      let score = entry.weight ?? 0;
      score += title === q ? 100 : title.startsWith(q) ? 60 : 0;
      // A few letters inside a long text say less than most of the text.
      if (title.includes(q)) score += (40 * q.length) / title.length;
      if (all.includes(q)) score += 15;
      score += terms.filter((term) => title.includes(term)).length * 5;
      return { entry, score };
    })
    .filter((hit) => hit !== null)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12)
    .map((hit) => hit.entry);
}
