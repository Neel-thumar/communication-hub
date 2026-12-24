import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { ApiError } from "../api/client";
import { GoogleButton } from "../components/GoogleButton";
import { errorMessage } from "../components/dialogs";
import { Button, ErrorBanner, Field, TextInput } from "../components/ui";
import { useAuth } from "../lib/auth";

/** Back from Google as a new person: only a username is missing. */
export function GoogleSignupPage() {
  const { api, googleSignup } = useAuth();
  const navigate = useNavigate();
  const [next] = useState(() =>
    new URLSearchParams(window.location.search).get("next") === "join"
      ? ("join" as const)
      : undefined,
  );
  const [step, setStep] = useState<"loading" | "form" | "expired">("loading");
  const [username, setUsername] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.googleSignupInfo().then(
      ({ suggestedUsername }) => {
        if (cancelled) return;
        setUsername(suggestedUsername);
        setStep("form");
      },
      (err: unknown) => {
        if (cancelled) return;
        // Only a clear "no" means expired; else the form can still be sent.
        if (err instanceof ApiError && err.status === 400) setStep("expired");
        else {
          setError(errorMessage(err));
          setStep("form");
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [api]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await googleSignup(username);
      void navigate(next === "join" ? "/join" : "/overview", { replace: true });
    } catch (err) {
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
            {step === "expired" ? "Start again" : "Pick a username"}
          </h1>
          {step !== "expired" && (
            <p className="mt-1 text-sm text-slate-600">
              Google knows you. This is the last step.
            </p>
          )}
        </div>

        {step === "loading" && (
          <p role="status" className="text-center text-sm text-slate-600">
            Loading…
          </p>
        )}
        {step === "expired" && (
          <div className="space-y-4 rounded-2xl bg-white p-6 text-sm text-slate-700 shadow-sm ring-1 ring-slate-200">
            <p>
              This sign-up has expired or was already finished. No account was
              made just now.
            </p>
            <GoogleButton {...(next && { next })} />
          </div>
        )}
        {step === "form" && (
          <form
            onSubmit={submit}
            className="space-y-5 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200"
          >
            {error && <ErrorBanner message={error} />}
            <Field
              label="Username"
              hint="Other members see this name. 3 to 32 characters: lowercase letters, digits, dots, dashes or underscores."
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
                  maxLength={64}
                  required
                  autoFocus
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
            <p className="text-xs text-slate-500">
              This makes a new account. Already have one with a password?{" "}
              <a className="text-indigo-700 underline" href="/login">
                Sign in with it
              </a>{" "}
              instead.
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
