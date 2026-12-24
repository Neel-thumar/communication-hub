/**
 * The computer side of the terminal (`linkwell`), in one place. While
 * `installCommand` is null, `/terminal` and the home page say "coming soon";
 * set it (and the details) when the program is published.
 */
export interface TerminalRelease {
  /** One line to paste into a terminal on the computer. */
  installCommand: string | null;
  version: string | null;
  sizeMb: number | null;
  sha256: string | null;
  /** Where people can read the source. */
  sourceUrl: string | null;
  /** Systems it runs on today. */
  systems: readonly string[];
  /** First app version with the terminal screen. */
  minAppVersion: string | null;
}

export const terminalApp: TerminalRelease = {
  installCommand: null,
  version: null,
  sizeMb: null,
  sha256: null,
  sourceUrl: null,
  systems: ["Linux"],
  minAppVersion: null,
};

export const terminalAvailable = (release = terminalApp) =>
  !!release.installCommand?.trim();
