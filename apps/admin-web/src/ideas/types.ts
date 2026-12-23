export type Tier = "quick" | "weekend" | "ambitious";

/** What every idea folder's `idea.ts` exports as default. */
export interface Idea {
  /** Same as the folder name, and the address: /ideas/<id>. */
  id: string;
  /** Place in the gallery and in "next idea". */
  order: number;
  tier: Tier;
  title: string;
  /** One sentence: what it does for you. */
  pitch: string;
  /** The parts of Linkwell it uses, short. */
  uses: string[];
  /** The task part of the prompt; the shared intro is put before it. */
  task: string;
  /** Suits the client-side encryption recipe, so the prompt can add it. */
  encrypt?: boolean;
  /** The page's main colours; the shell's bar and door use them too. */
  colors: { bg: string; ink: string; accent: string };
}
