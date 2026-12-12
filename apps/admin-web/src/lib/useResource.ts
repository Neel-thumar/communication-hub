import { useCallback, useEffect, useMemo, useState } from "react";

export interface Resource<T> {
  /** The last successful result of the same request, kept visible while it reloads. */
  data: T | undefined;
  error: Error | undefined;
  loading: boolean;
  reload: () => void;
}

/**
 * Loads data for a page. Pass a stable `load` (useCallback); a new `load`
 * or `reload()` starts a fresh request and ignores any still in flight.
 */
export function useResource<T>(load: () => Promise<T>): Resource<T> {
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const request = useMemo(() => ({ load, version }), [load, version]);
  const [result, setResult] = useState<{
    request: typeof request;
    data?: T;
    error?: Error;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    request.load().then(
      (data) => {
        if (!cancelled) setResult({ request, data });
      },
      (error: unknown) => {
        if (!cancelled) {
          setResult({
            request,
            error: error instanceof Error ? error : new Error(String(error)),
          });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [request]);

  const settled = result?.request === request;
  // Stale data is only kept while refreshing the same request; a different
  // request (for example another channel) must never show the old results.
  const sameRequest = result?.request.load === load;
  return {
    data: sameRequest ? result?.data : undefined,
    error: settled ? result?.error : undefined,
    loading: !settled,
    reload,
  };
}
