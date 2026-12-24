import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useNavigate } from "react-router";
import {
  ApiError,
  type GuestJoinResponse,
  type InvitePreviewResponse,
} from "../api/client";
import { GoogleButton, OrLine, useGoogle } from "../components/GoogleButton";
import { errorMessage } from "../components/dialogs";
import { OneTimeBox } from "../components/OneTimeBox";
import { Badge, Button, ErrorBanner, Field, TextInput } from "../components/ui";
import { useAuth } from "../lib/auth";
import { roleHelp } from "../lib/invites";
import { useToast } from "../lib/toast";

// The request token of a waiting guest survives a reload of this tab only.
const requestKey = "linkwell.guestRequest";
// The invitation, while the person is away signing in with Google.
const inviteKey = "linkwell.joinInvite";
const pollMs = 5000;

function readStored(key = requestKey): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}
function store(value: string | null, key = requestKey) {
  try {
    if (value) window.sessionStorage.setItem(key, value);
    else window.sessionStorage.removeItem(key);
  } catch {
    // Storage may be blocked; polling still works from memory.
  }
}

type Guest =
  | { step: "form" }
  | { step: "waiting"; requestToken: string }
  | { step: "denied" }
  | { step: "gone" }
  | { step: "done"; displayName: string; token: string };

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <img
            src="/favicon.svg"
            alt=""
            className="mx-auto mb-4 size-12 rounded-xl shadow-sm"
          />
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Join a channel
          </h1>
        </div>
        <div className="space-y-5 rounded-2xl bg-white p-6 text-sm text-slate-700 shadow-sm ring-1 ring-slate-200">
          {children}
        </div>
      </div>
    </div>
  );
}

function Message({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div role="status">
      <p className="font-medium text-slate-900">{title}</p>
      {children && <div className="mt-2">{children}</div>}
    </div>
  );
}

function InlineSignIn({ token }: { token: string }) {
  const { login } = useAuth();
  const google = useGoogle();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
        err instanceof ApiError && err.status === 401
          ? "Invalid username or password."
          : errorMessage(err),
      );
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4" aria-label="Sign in">
      <p>Sign in to join this channel.</p>
      {error && <ErrorBanner message={error} />}
      <Field label="Username">
        {({ id }) => (
          <TextInput
            id={id}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            required
          />
        )}
      </Field>
      <Field label="Password">
        {({ id }) => (
          <TextInput
            id={id}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        )}
      </Field>
      <Button type="submit" variant="primary" loading={busy} className="w-full">
        Sign in
      </Button>
      {google.signIn && (
        <>
          <OrLine />
          <GoogleButton next="join" onLeave={() => store(token, inviteKey)} />
        </>
      )}
      <p className="text-xs text-slate-500">
        {google.signup
          ? "New here? Continue with Google makes an account, then brings you back to this invitation."
          : "Need an account? Ask an admin for a signup link."}
      </p>
    </form>
  );
}

function GuestJoin({
  token,
  preview,
}: {
  token: string;
  preview: InvitePreviewResponse | null;
}) {
  const { api } = useAuth();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A stored request token lets a reload keep waiting.
  const [guest, setGuest] = useState<Guest>(() => {
    const saved = readStored();
    return saved ? { step: "waiting", requestToken: saved } : { step: "form" };
  });
  const inFlight = useRef(false);

  const apply = useCallback((result: GuestJoinResponse) => {
    if (result.status === "joined") {
      store(null);
      setGuest({
        step: "done",
        displayName: result.displayName,
        token: result.token,
      });
    } else if (result.status === "pending") {
      // Polling replies carry no requestToken; keep waiting with the old one.
      if (result.requestToken) {
        store(result.requestToken);
        setGuest({ step: "waiting", requestToken: result.requestToken });
      }
    } else {
      store(null);
      setGuest({ step: result.status });
    }
  }, []);

  const check = useCallback(
    async (requestToken: string) => {
      if (inFlight.current) return;
      inFlight.current = true;
      setChecking(true);
      setError(null);
      try {
        apply(await api.guestStatus(requestToken));
      } catch (err) {
        // A transient failure keeps waiting; the next check retries.
        setError(errorMessage(err));
      } finally {
        inFlight.current = false;
        setChecking(false);
      }
    },
    [api, apply],
  );

  const waitingToken = guest.step === "waiting" ? guest.requestToken : null;
  useEffect(() => {
    if (!waitingToken) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void check(waitingToken);
    }, pollMs);
    return () => clearInterval(timer);
  }, [waitingToken, check]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const displayName = name.trim();
    if (displayName.length < 1 || displayName.length > 40) {
      setError("Pick a name between 1 and 40 characters.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      apply(await api.joinAsGuest(token, displayName));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (guest.step === "done") {
    return (
      <div className="space-y-4">
        <p className="font-medium text-slate-900">
          You joined{preview ? ` “${preview.channelName}”` : ""} as{" "}
          {guest.displayName}.
        </p>
        <OneTimeBox
          title="Copy your guest token now. It is shown only once."
          value={guest.token}
          inputLabel="Guest token"
          copyLabel="Copy token"
        >
          Use it as a bearer token, together with your name, in the API. Or open
          the chat page and sign in with that name and token.
        </OneTimeBox>
        <a
          href={`/linkwell-chat#${new URLSearchParams({ name: guest.displayName, token: guest.token })}`}
          className="inline-block rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-500"
        >
          Open the chat page
        </a>
      </div>
    );
  }
  if (guest.step === "denied") {
    return (
      <Message title="Your request was declined.">
        The owner did not let you in. You can ask them for a new link.
      </Message>
    );
  }
  if (guest.step === "gone") {
    return (
      <Message title="This request is no longer available.">
        It may have expired or been removed. Ask for a new invitation link.
      </Message>
    );
  }
  if (guest.step === "waiting") {
    return (
      <div className="space-y-3">
        <Message title="Request sent, waiting for approval.">
          The owner has to let you in. This page checks every few seconds, so
          keep it open.
        </Message>
        {error && <ErrorBanner message={error} />}
        <Button
          loading={checking}
          onClick={() => void check(guest.requestToken)}
        >
          Check now
        </Button>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="space-y-4" aria-label="Join as guest">
      <p>You can join without an account. Pick the name others will see.</p>
      {error && <ErrorBanner message={error} />}
      <Field label="Your name" hint="1 to 40 characters.">
        {({ id, describedBy }) => (
          <TextInput
            id={id}
            aria-describedby={describedBy}
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
            required
          />
        )}
      </Field>
      <Button type="submit" variant="primary" loading={busy} className="w-full">
        Join as guest
      </Button>
    </form>
  );
}

export function JoinPage() {
  const { api, state } = useAuth();
  const navigate = useNavigate();
  const notify = useToast();
  // The token sits in the hash so it never reaches server logs; read it once
  // and remove it from the address bar.
  // Back from Google there is no hash; the invitation waited in this tab.
  const [token] = useState(
    () => window.location.hash.replace(/^#/, "") || readStored(inviteKey) || "",
  );
  const [preview, setPreview] = useState<InvitePreviewResponse | null>(null);
  const [problem, setProblem] = useState<"invalid" | string | null>(null);
  const [fetched, setFetched] = useState(false);
  const loaded = fetched || !token;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<"pending" | "already_member" | null>(
    null,
  );
  const resuming = !token && readStored() !== null;

  useEffect(() => {
    store(null, inviteKey);
    if (window.location.hash) {
      window.history.replaceState(
        null,
        "",
        window.location.pathname + window.location.search,
      );
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    api.previewInvite(token).then(
      (result) => {
        if (cancelled) return;
        setPreview(result);
        setFetched(true);
      },
      (err: unknown) => {
        if (cancelled) return;
        setProblem(
          err instanceof ApiError && err.status === 400
            ? "invalid"
            : errorMessage(err),
        );
        setFetched(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [api, token]);

  async function join() {
    setBusy(true);
    setError(null);
    try {
      const result = await api.acceptInvite(token);
      if (result.status === "joined") {
        notify(`You joined “${preview?.channelName ?? "the channel"}”.`);
        void navigate("/channels", { replace: true });
        return;
      }
      setOutcome(result.status);
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 400
          ? "This invitation is not valid. It may have expired, been used up or been revoked."
          : errorMessage(err),
      );
    } finally {
      setBusy(false);
    }
  }

  if (!loaded || state.status === "loading") {
    return (
      <Shell>
        <p role="status">Checking the invitation…</p>
      </Shell>
    );
  }

  // A waiting guest reloaded the page: the link is gone but the request lives on.
  if (resuming && !preview) {
    return (
      <Shell>
        <GuestJoin token="" preview={null} />
      </Shell>
    );
  }

  if (problem === "invalid" || (!token && !preview)) {
    return (
      <Shell>
        <Message title="This invitation link doesn't work.">
          It may have expired, been used up or been revoked, or the link is
          incomplete. Ask the person who invited you for a new one.
        </Message>
        <a className="text-indigo-700 underline" href="/overview">
          Go to the console
        </a>
      </Shell>
    );
  }
  if (problem) {
    return (
      <Shell>
        <ErrorBanner message={problem} />
      </Shell>
    );
  }
  if (!preview) return null;

  const signedIn = state.status === "authenticated";
  return (
    <Shell>
      <div>
        <p className="text-xs tracking-wide text-slate-500 uppercase">
          You are invited to
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-2 text-lg font-semibold text-slate-900">
          {preview.channelName}
          <Badge tone={preview.channelType === "chat" ? "sky" : "indigo"}>
            {preview.channelType === "chat" ? "Chat" : "JSON"}
          </Badge>
        </p>
        <p className="mt-1">Invited by {preview.invitedBy}.</p>
      </div>
      <ul className="list-disc space-y-1 pl-5">
        <li>{roleHelp[preview.role]}</li>
        <li>
          {preview.requireApproval
            ? "The owner must approve your request before you get in."
            : "You get in right away."}
        </li>
        <li>
          {preview.history === "all"
            ? "You can see older messages."
            : "Older messages are hidden. You see messages from when you join."}
        </li>
      </ul>

      {signedIn && outcome === null && (
        <div className="space-y-3">
          {error && <ErrorBanner message={error} />}
          <p>
            Signed in as <strong>{state.account.username}</strong>.
          </p>
          <Button
            variant="primary"
            loading={busy}
            onClick={() => void join()}
            className="w-full"
          >
            Join channel
          </Button>
        </div>
      )}
      {signedIn && outcome === "pending" && (
        <Message title="Waiting for the owner's approval.">
          You will see the channel in your list once the owner lets you in.
        </Message>
      )}
      {signedIn && outcome === "already_member" && (
        <Message title="You are already a member of this channel.">
          <a className="text-indigo-700 underline" href="/channels">
            Go to your channels
          </a>
        </Message>
      )}

      {!signedIn && preview.audience === "account" && (
        <InlineSignIn token={token} />
      )}
      {!signedIn && preview.audience === "anyone" && (
        <div className="space-y-5">
          <GuestJoin token={token} preview={preview} />
        </div>
      )}
    </Shell>
  );
}
