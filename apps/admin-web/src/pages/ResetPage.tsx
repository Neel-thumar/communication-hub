import { useEffect, useState, type FormEvent } from "react";
import { Button, ErrorBanner, Field, TextInput } from "../components/ui";
import { errorMessage } from "../components/dialogs";
import { useApi } from "../lib/auth";
import { checkSignup } from "./SignupPage";

/**
 * Public `/reset#<token>`: an admin-issued one-time link lets a person choose
 * a new password. It does not sign them in; they sign in again afterwards.
 */
export function ResetPage() {
  const api = useApi();
  // Like signup: the token lives in the hash so it never reaches server logs.
  const [token] = useState(() => window.location.hash.replace(/^#/, ""));
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (window.location.hash) {
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search,
      );
    }
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    // Reuse the password rules of signup (the username part is not relevant).
    const problem = checkSignup("reset-user", password, repeat);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.resetPassword(token, password);
      setDone(true);
    } catch (err) {
      setPassword("");
      setRepeat("");
      setError(errorMessage(err));
    } finally {
      setBusy(false);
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
            Choose a new password
          </h1>
        </div>
        {done ? (
          <div
            role="status"
            className="rounded-2xl bg-white p-6 text-sm text-slate-700 shadow-sm ring-1 ring-slate-200"
          >
            <p className="font-medium text-slate-900">Password changed.</p>
            <p className="mt-2">
              You were signed out everywhere. Sign in with your new password.
            </p>
            <a
              className="mt-4 inline-block rounded-lg bg-indigo-600 px-3.5 py-2 font-medium text-white hover:bg-indigo-500"
              href="/overview"
            >
              Sign in
            </a>
          </div>
        ) : !token ? (
          <div className="rounded-2xl bg-white p-6 text-sm text-slate-700 shadow-sm ring-1 ring-slate-200">
            <p className="font-medium text-slate-900">
              This link is missing its reset code.
            </p>
            <p className="mt-2">Ask an admin for a new reset link.</p>
          </div>
        ) : (
          <form
            onSubmit={submit}
            className="space-y-5 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200"
          >
            {error && <ErrorBanner message={error} />}
            <Field label="New password" hint="At least 12 characters.">
              {({ id, describedBy }) => (
                <TextInput
                  id={id}
                  aria-describedby={describedBy}
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  required
                  autoFocus
                />
              )}
            </Field>
            <Field label="Repeat password">
              {({ id, describedBy }) => (
                <TextInput
                  id={id}
                  aria-describedby={describedBy}
                  type="password"
                  value={repeat}
                  onChange={(e) => setRepeat(e.target.value)}
                  autoComplete="new-password"
                  required
                />
              )}
            </Field>
            <Button type="submit" variant="primary" loading={busy}>
              Change password
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
