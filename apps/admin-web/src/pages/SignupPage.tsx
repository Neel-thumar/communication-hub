import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { GoogleButton, OrLine, useGoogle } from "../components/GoogleButton";
import { Button, ErrorBanner, Field, TextInput } from "../components/ui";
import { errorMessage } from "../components/dialogs";
import { useAuth } from "../lib/auth";

const usernameRule = /^[a-z0-9][a-z0-9._-]{2,31}$/;

/** Returns a friendly problem with the form, or null when it looks fine. */
export function checkSignup(
  username: string,
  password: string,
  repeat: string,
): string | null {
  if (!usernameRule.test(username)) {
    return "Usernames are 3 to 32 characters: lowercase letters, digits, dots, dashes or underscores, starting with a letter or digit.";
  }
  if (password.length < 12 || password.length > 128) {
    return "Passwords must be 12 to 128 characters long.";
  }
  if (password !== repeat) return "The two passwords don't match.";
  return null;
}

export function SignupPage() {
  const { signup } = useAuth();
  const navigate = useNavigate();
  const google = useGoogle();
  // The token lives in the hash so it never reaches server logs; read it once
  // and remove it from the address bar.
  const [invite] = useState(() => window.location.hash.replace(/^#/, ""));
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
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
    const problem = checkSignup(username, password, repeat);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signup(invite, username, password);
      void navigate("/overview", { replace: true });
    } catch (err) {
      setPassword("");
      setRepeat("");
      setBusy(false);
      setError(errorMessage(err));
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
            Create your account
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            You were invited to Linkwell.
          </p>
        </div>

        {!invite ? (
          <div className="rounded-2xl bg-white p-6 text-sm text-slate-700 shadow-sm ring-1 ring-slate-200">
            <p className="font-medium text-slate-900">
              This link is missing its invitation.
            </p>
            <p className="mt-2">
              Ask the person who invited you for a new link, then open it again.
            </p>
            {google.signup && (
              <div className="mt-4 space-y-3">
                <p>Or make an account without one:</p>
                <GoogleButton />
              </div>
            )}
            <p className="mt-4">
              Already have an account?{" "}
              <a className="text-indigo-700 underline" href="/overview">
                Sign in
              </a>
            </p>
          </div>
        ) : (
          <form
            onSubmit={submit}
            className="space-y-5 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200"
          >
            {error && <ErrorBanner message={error} />}
            <Field
              label="Username"
              hint="Lowercase letters, digits, dots, dashes or underscores."
            >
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
            <Field label="Password" hint="At least 12 characters.">
              {({ id, describedBy }) => (
                <TextInput
                  id={id}
                  aria-describedby={describedBy}
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  required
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
            <Button
              type="submit"
              variant="primary"
              loading={busy}
              className="w-full"
            >
              Create account
            </Button>
            {google.signup && (
              <>
                <OrLine />
                <GoogleButton />
              </>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
