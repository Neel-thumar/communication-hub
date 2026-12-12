import { useEffect, useRef, useState } from "react";
import { Button } from "./ui";
import { CheckIcon, CopyIcon } from "./icons";

export function CopyButton({
  value,
  label = "Copy",
  size = "sm",
  iconOnly = false,
}: {
  value: string;
  label?: string;
  size?: "sm" | "md";
  /** A compact icon button; the label is still announced to screen readers. */
  iconOnly?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  const icon = copied ? (
    <CheckIcon className="size-4 text-emerald-600" />
  ) : (
    <CopyIcon className="size-4" />
  );

  if (iconOnly) {
    return (
      <Button
        size="sm"
        variant="ghost"
        className="!p-1"
        aria-label={copied ? "Copied" : label}
        title={label}
        onClick={copy}
      >
        {icon}
      </Button>
    );
  }

  return (
    <Button size={size} onClick={copy}>
      {icon}
      <span aria-live="polite">{copied ? "Copied" : label}</span>
    </Button>
  );
}
