import type { Idea } from "../types";

export default {
  id: "audit-notary",
  order: 12,
  tier: "ambitious",
  title: "The scarf that can’t lie",
  pitch:
    "A log where every line is knitted to the one before. Change an old one, and it shows.",
  uses: ["json channel", "cursors", "peek=true", "your own hashing"],
  task: `Build a tamper-evident log on a json channel called "log", and a verifier for it. Three small commands, one shared file for the hashing.
1. The writer: "log add <text>" publishes {seq, prev, body, hash}. hash is SHA-256 (hex) of the UTF-8 string of seq, prev and body, joined by line breaks, with body as JSON.stringify gives it. prev is the hash of the entry before; for the very first entry it is 64 zeros. Only one writer may run at a time: take a file lock, read the newest entry, then publish. If publishing fails or times out, read the newest entry again before trying once more, so nothing is written twice or forked. The payload limit is 65536 bytes.
2. The archive: Linkwell keeps only the newest messages of a channel (30 by default, at most 1000). Append every new entry to a local file, one JSON object per line. Page with after=<last cursor>, limit=100 and peek=true, sort by cursor yourself, and stop with a clear error if entries were lost before you archived them.
3. The witness: after every entry, store its seq and hash in a second place that the writer cannot change, for example a second channel that belongs to somebody else, or a sheet of paper. Without it, somebody who can rewrite the log can also make all the hashes again, or cut entries off the end, and nobody can tell.
4. The verifier: "log verify" reads the archive and then the channel, recomputes every hash, checks every prev, reports the first entry that doesn't fit and why, and compares with the witness. It must be able to start from an archived hash. Exit code 0 only if everything fits; say clearly which entries were checked and up to where the witness reaches.
Write tests that change a word, remove an entry from the middle, remove the last entry, and rebuild the whole chain. The last two must only be caught by the witness. Say in the README what this does not prove: that an entry was true when it was written.`,
  colors: { bg: "#b3a2b3", ink: "#2b2030", accent: "#d8a63a" },
} satisfies Idea;
