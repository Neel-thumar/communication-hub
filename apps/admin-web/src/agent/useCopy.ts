import { useState } from "react";

/** Copies text and remembers for a moment which button did (`copied`). */
export function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 1800);
    } catch {
      setCopied(null);
      window.prompt("Copy this:", text);
    }
  };
  return { copied, copy };
}
