import type { ReactNode } from "react";
import { CopyButton } from "../components/CopyButton";

/** The address the reader is on, so examples work as pasted. */
export const origin =
  typeof window === "undefined" ? "https://your-hub" : window.location.origin;

export function H1({ children }: { children: ReactNode }) {
  return (
    <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
      {children}
    </h1>
  );
}

export function Lead({ children }: { children: ReactNode }) {
  return <p className="mt-3 max-w-3xl text-base text-slate-600">{children}</p>;
}

export function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="mt-12 scroll-mt-20">
      <h2 className="border-b border-slate-200 pb-2 text-xl font-semibold text-slate-900">
        <a href={`#${id}`} className="hover:underline">
          {title}
        </a>
      </h2>
      <div className="mt-4 space-y-4 text-sm leading-6 text-slate-700">
        {children}
      </div>
    </section>
  );
}

export function H3({ children }: { children: ReactNode }) {
  return (
    <h3 className="pt-2 text-base font-semibold text-slate-900">{children}</h3>
  );
}

export function Code({ children }: { children: ReactNode }) {
  return (
    <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[0.85em] text-slate-800">
      {children}
    </code>
  );
}

/** A copyable code block. */
export function Pre({ children, label }: { children: string; label?: string }) {
  const text = children.replace(/^\n/, "").replace(/\s+$/, "");
  return (
    <div className="overflow-hidden rounded-lg bg-slate-900">
      <div className="flex items-center justify-between border-b border-slate-700 px-3 py-1.5">
        <span className="text-xs text-slate-400">{label ?? ""}</span>
        <CopyButton value={text} iconOnly label="Copy code" />
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-xs leading-5 text-slate-100">
        {text}
      </pre>
    </div>
  );
}

export function Callout({
  tone = "info",
  title,
  children,
}: {
  tone?: "info" | "warn";
  title: string;
  children: ReactNode;
}) {
  const style =
    tone === "warn"
      ? "border-amber-300 bg-amber-50 text-amber-900"
      : "border-indigo-200 bg-indigo-50 text-indigo-900";
  return (
    <div className={`rounded-lg border p-3 text-sm ${style}`}>
      <p className="font-semibold">{title}</p>
      <div className="mt-1 space-y-1">{children}</div>
    </div>
  );
}

export interface Row {
  cells: ReactNode[];
}

export function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
      <table className="w-full text-left text-sm">
        <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
          <tr>
            {head.map((h) => (
              <th key={h} className="px-3 py-2 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row, i) => (
            <tr key={i} className="align-top">
              {row.map((cell, j) => (
                <td key={j} className="px-3 py-2">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** `METHOD /path` in a monospace chip. */
export function Endpoint({ method, path }: { method: string; path: string }) {
  const colour =
    method === "GET"
      ? "text-emerald-700"
      : method === "DELETE"
        ? "text-red-700"
        : "text-indigo-700";
  return (
    <span className="whitespace-nowrap font-mono text-xs">
      <span className={`font-semibold ${colour}`}>{method}</span> {path}
    </span>
  );
}
