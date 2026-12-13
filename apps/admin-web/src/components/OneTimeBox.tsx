import type { ReactNode } from "react";
import { CopyButton } from "./CopyButton";
import { Button } from "./ui";

/** The "shown once, copy it" box for links and tokens; the value is never kept elsewhere. */
export function OneTimeBox({
  title,
  children,
  value,
  inputLabel,
  copyLabel,
  onDone,
}: {
  title: string;
  children?: ReactNode;
  value: string;
  inputLabel: string;
  copyLabel: string;
  onDone?: (() => void) | undefined;
}) {
  return (
    <div className="rounded-lg bg-amber-50 p-4 ring-1 ring-amber-200">
      <p className="text-sm font-medium text-amber-900">{title}</p>
      {children && (
        <div className="mt-1 text-sm text-amber-900">{children}</div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          readOnly
          aria-label={inputLabel}
          value={value}
          onFocus={(e) => e.currentTarget.select()}
          className="min-w-0 flex-1 rounded-lg bg-white px-3 py-2 font-mono text-xs text-slate-900 ring-1 ring-slate-300"
        />
        <CopyButton value={value} label={copyLabel} size="md" />
        {onDone && <Button onClick={onDone}>Done</Button>}
      </div>
    </div>
  );
}
