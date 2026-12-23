/** For tests only: the server's source, to compare the docs with. */
const join = (glob: Record<string, unknown>) =>
  Object.values(glob as Record<string, string>).join("\n");

export const routeSource = join(
  import.meta.glob("../../../../api/src/http/routes/*.ts", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
);
const source =
  routeSource +
  join(
    import.meta.glob(
      [
        "../../../../api/src/*.ts",
        "../../../../api/src/http/*.ts",
        "../../../../../packages/application/src/*.ts",
      ],
      { query: "?raw", import: "default", eager: true },
    ),
  );

const literals = [
  ...source.matchAll(/"((?:[^"\\\n]|\\.)+)"|'((?:[^'\\\n]|\\.)+)'/g),
].map((m) => (m[1] ?? m[2])!.replace(/\\(.)/g, "$1"));
const plain = new Set(literals);
/** `${label} must be …` as a pattern: any value may stand in the gaps. */
const templates = [...source.matchAll(/`([^`]*\$\{[^`]*)`/g)]
  .map((m) => m[1]!.split(/\$\{[^}]*\}/))
  .filter((parts) => parts.join("").replace(/\W/g, "").length > 12)
  .map(
    (parts) =>
      new RegExp(
        `^${parts.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".+")}$`,
      ),
  );

/** Whether the server can send this text; `{n}` stands for a number. */
export const serverSays = (text: string) =>
  plain.has(text) || templates.some((t) => t.test(text.replace("{n}", "50")));
