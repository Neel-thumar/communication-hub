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
  /** Per download, for people who check it; the installer checks it too. */
  sha256: readonly { file: string; sum: string }[];
  /** Where people can read the source. */
  sourceUrl: string | null;
  /** Systems it runs on today. */
  systems: readonly string[];
  /** First app version with the terminal screen. */
  minAppVersion: string | null;
}

export const terminalApp: TerminalRelease = {
  installCommand:
    "curl -fsSL https://github.com/Neel-thumar/linkwell-terminal/releases/latest/download/install.sh | sh",
  version: "0.1.1",
  sizeMb: 8,
  sha256: [
    {
      file: "linkwell-linux-amd64",
      sum: "b2a3b80e98e4b3b4203ddf6af0d1ea070e1eb05326eb19131c87fae8fbb0974c",
    },
    {
      file: "linkwell-linux-arm64",
      sum: "1fc750850d3d173a3b3414e96e03895470d06d336e4713da1531a1e26e1f6795",
    },
  ],
  sourceUrl: "https://github.com/Neel-thumar/linkwell-terminal",
  systems: ["Linux"],
  minAppVersion: "1.6.0",
};

export const terminalAvailable = (release = terminalApp) =>
  !!release.installCommand?.trim();
