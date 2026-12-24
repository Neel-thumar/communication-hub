import { useEffect, useState, type FormEvent } from "react";
import { GoogleButton, OrLine, useGoogle } from "../components/GoogleButton";
import { ShieldIcon } from "../components/icons";
import { Button, ErrorBanner, Field, TextInput } from "../components/ui";
import { ApiError } from "../api/client";
import { useAuth } from "../lib/auth";

/** Why the server sent somebody back from Google (`/login?google=...`). */
const googleProblems: Record<string, string> = {
  cancelled: "Google sign-in was cancelled.",
  expired: "Google sign-in took too long. Please try again.",
  busy: "Too many attempts. Wait a minute, then try again.",
  closed:
    "New accounts can't be made with Google right now. Ask an admin for an invitation.",
  failed: "Google sign-in didn't work. Please try again.",
};

function googleProblem(): string | null {
  const reason = new URLSearchParams(window.location.search).get("google");
  return reason === null
    ? null
    : (googleProblems[reason] ?? googleProblems.failed!);
}

export function LoginPage({ notice }: { notice?: string | undefined }) {
  const { login } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(googleProblem);
  const google = useGoogle();

  // Said once: a reload or a bookmark shouldn't repeat it.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("google")) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(username, password);
    } catch (err) {
      setPassword("");
      setBusy(false);
      setError(
        err instanceof ApiError && err.status === 0
          ? err.message
          : err instanceof ApiError && err.status === 401
            ? "Invalid username or password. After five failed attempts an account is locked for 15 minutes."
            : "Sign-in failed. Please try again.",
      );
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <img
            src="/favicon.svg"
            alt=""
            className="mx-auto mb-4 size-12 rounded-xl shadow-sm"
          />
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Linkwell
          </h1>
          <p className="mt-1 text-sm text-slate-600">Sign in</p>
        </div>

        <form
          onSubmit={submit}
          className="space-y-5 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200"
        >
          {notice && !error && (
            <div
              role="status"
              className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200"
            >
              {notice}
            </div>
          )}
          {error && <ErrorBanner message={error} />}

          <Field label="Username">
            {({ id, describedBy }) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
                autoFocus
              />
            )}
          </Field>
          <Field label="Password">
            {({ id, describedBy }) => (
              <TextInput
                id={id}
                aria-describedby={describedBy}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            )}
          </Field>

          <Button
            type="submit"
            variant="primary"
            loading={busy}
            className="w-full"
          >
            Sign in
          </Button>
          {google.signIn && (
            <>
              <OrLine />
              <GoogleButton />
            </>
          )}
        </form>

        <div className="mt-4 space-y-2 rounded-2xl bg-white p-4 text-sm shadow-sm ring-1 ring-slate-200">
          <p className="text-xs font-medium text-slate-500">
            Not an account? Other ways in
          </p>
          <a
            href="/linkwell-chat"
            className="block rounded-lg px-3 py-2 text-slate-800 ring-1 ring-slate-200 hover:bg-slate-50"
          >
            Sign in as a device
            <span className="block text-xs text-slate-500">
              Device name + token. Opens all of its chats.
            </span>
          </a>
          <a
            href="/linkwell-chat/new"
            className="block rounded-lg px-3 py-2 text-slate-800 ring-1 ring-slate-200 hover:bg-slate-50"
          >
            Join a chat with a token
            <span className="block text-xs text-slate-500">
              Any token + a chat ID. No sign-in.
            </span>
          </a>
        </div>
        <p className="mt-4 text-center text-xs text-slate-500">
          {google.signup
            ? "New here? Continue with Google to make an account, or open the invitation you were given."
            : "Have an invitation? Open the link you were given."}
        </p>
        <p className="mt-6 flex items-center justify-center gap-1.5 text-xs text-slate-500">
          <ShieldIcon className="size-4" />
          Private area. Sessions end after 8 hours.
        </p>
        <p className="mt-3 text-center text-xs">
          <a className="text-indigo-700 underline" href="/docs">
            Documentation
          </a>
        </p>
      </div>
    </div>
  );
}
