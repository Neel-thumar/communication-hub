import { useEffect, useState } from "react";
import { useApi } from "../lib/auth";

/** What the server allows with Google; both false until it has answered. */
export function useGoogle(): { signIn: boolean; signup: boolean } {
  const api = useApi();
  const [google, setGoogle] = useState({ signIn: false, signup: false });
  useEffect(() => {
    let cancelled = false;
    api.publicConfig().then(
      (config) => {
        if (cancelled) return;
        setGoogle({
          signIn: config.googleSignIn,
          signup: config.googleSignup,
        });
      },
      // Without an answer the page simply has no Google button.
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [api]);
  return google;
}

/** A plain link: the server sends the browser on to Google and back. */
export function GoogleButton({
  next,
  onLeave,
}: {
  next?: "join";
  onLeave?: () => void;
}) {
  return (
    <a
      href={`/api/v1/auth/google/start${next ? `?next=${next}` : ""}`}
      onClick={onLeave}
      className="flex w-full items-center justify-center gap-2.5 rounded-lg bg-white px-3.5 py-2 text-sm font-medium text-slate-700 ring-1 ring-slate-300 transition-colors hover:bg-slate-50"
    >
      {/* Google's mark, in the colours its branding rules require. */}
      <svg viewBox="0 0 48 48" className="size-4.5" aria-hidden="true">
        <path
          fill="#EA4335"
          d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        />
        <path
          fill="#4285F4"
          d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        />
        <path
          fill="#FBBC05"
          d="M10.53 28.59A14.5 14.5 0 0 1 9.77 24c0-1.6.27-3.14.76-4.59l-7.98-6.19A23.9 23.9 0 0 0 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        />
        <path
          fill="#34A853"
          d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        />
      </svg>
      Continue with Google
    </a>
  );
}

export function OrLine() {
  return (
    <div className="flex items-center gap-3 text-xs text-slate-500">
      <span className="h-px flex-1 bg-slate-200" />
      or
      <span className="h-px flex-1 bg-slate-200" />
    </div>
  );
}
