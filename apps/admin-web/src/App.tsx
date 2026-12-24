import { lazy, Suspense } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router";
import type { HubApi } from "./api/client";
import { AgentPhonePage } from "./agent/AgentPhonePage";
import { Layout } from "./components/Layout";
import { Button } from "./components/ui";
import { AuthProvider, useAuth } from "./lib/auth";
import { ToastProvider } from "./lib/toast";
import { AccessPage } from "./pages/AccessPage";
import { ChannelsPage } from "./pages/ChannelsPage";
import { CredentialsPage } from "./pages/CredentialsPage";
import { DevicesPage } from "./pages/DevicesPage";
import { LoginPage } from "./pages/LoginPage";
import { MessagesPage } from "./pages/MessagesPage";
import { AdminDashboardPage } from "./pages/AdminDashboardPage";
import { SettingsPage } from "./pages/SettingsPage";
import { OverviewPage } from "./pages/OverviewPage";
import { PeoplePage } from "./pages/PeoplePage";
import { JoinPage } from "./pages/JoinPage";
import { StartPage } from "./pages/StartPage";
import { ResetPage } from "./pages/ResetPage";
import { GoogleSignupPage } from "./pages/GoogleSignupPage";
import { SignupPage } from "./pages/SignupPage";
import { OperationsPage } from "./pages/OperationsPage";
import { SecurityPage } from "./pages/SecurityPage";

// Public pages load on their own, so a visitor to the home page doesn't
// download the console and chat (and the other way round).
const HomePage = lazy(() =>
  import("./site/home/HomePage").then((m) => ({ default: m.HomePage })),
);
const ChatApp = lazy(() =>
  import("./chat/ChatApp").then((m) => ({ default: m.ChatApp })),
);
const DocsApp = lazy(() =>
  import("./docs/DocsApp").then((m) => ({ default: m.DocsApp })),
);
const AgentWatchPage = lazy(() =>
  import("./agent/AgentWatchPage").then((m) => ({
    default: m.AgentWatchPage,
  })),
);
const AgentConnectPage = lazy(() =>
  import("./agent/AgentConnectPage").then((m) => ({
    default: m.AgentConnectPage,
  })),
);
const TerminalPage = lazy(() =>
  import("./terminal/TerminalPage").then((m) => ({ default: m.TerminalPage })),
);
const IdeasApp = lazy(() =>
  import("./ideas/IdeasApp").then((m) => ({ default: m.IdeasApp })),
);

function Gate() {
  const { state, retry } = useAuth();

  if (state.status === "loading") {
    return (
      <div
        role="status"
        aria-label="Loading"
        className="flex min-h-screen items-center justify-center"
      >
        <div className="size-8 animate-spin rounded-full border-4 border-indigo-200 border-t-indigo-600" />
      </div>
    );
  }

  if (state.status === "unavailable") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="text-xl font-semibold text-slate-900">
          Can't reach the hub
        </h1>
        <p className="max-w-sm text-sm text-slate-600">{state.message}</p>
        <Button variant="primary" onClick={retry}>
          Try again
        </Button>
      </div>
    );
  }

  if (state.status === "anonymous") return <LoginPage notice={state.notice} />;

  // Admins run the platform (dashboard, users, settings); members use devices
  // and chats. The API enforces the same split, so this is only the map.
  if (state.account.role === "admin") {
    return (
      <Routes>
        <Route element={<Layout />}>
          <Route path="dashboard" element={<AdminDashboardPage />} />
          <Route path="people" element={<PeoplePage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="security" element={<SecurityPage />} />
          <Route path="operations" element={<OperationsPage />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
      </Routes>
    );
  }
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="overview" element={<OverviewPage />} />
        <Route path="start" element={<StartPage />} />
        <Route path="devices" element={<DevicesPage />} />
        <Route path="credentials" element={<CredentialsPage />} />
        <Route path="channels" element={<ChannelsPage />} />
        <Route path="access" element={<AccessPage />} />
        <Route path="messages" element={<MessagesPage />} />
        <Route path="*" element={<Navigate to="/overview" replace />} />
      </Route>
    </Routes>
  );
}

/** The one sign-in address for everyone (admins and users): signed in already goes on to the console. */
function LoginRoute() {
  const { state } = useAuth();
  if (state.status === "authenticated")
    return <Navigate to="/overview" replace />;
  return <Gate />;
}

/** Public pages (chat, docs) sit outside the session: no /auth/me call. */
function Root({ api }: { api: HubApi }) {
  const { pathname } = useLocation();
  // /linkwell-chat signs in as a device; /linkwell-chat/new takes a token and a
  // chat ID with no sign-in. Both are public and skip the admin session.
  const chatPath = pathname.replace(/\/$/, "");
  if (chatPath === "/linkwell-chat") return <ChatApp mode="device" />;
  if (chatPath === "/linkwell-chat/new") return <ChatApp mode="token" />;
  // Public documentation, also outside the admin session.
  if (chatPath === "") return <HomePage />;
  if (chatPath === "/docs" || chatPath.startsWith("/docs/")) return <DocsApp />;
  if (chatPath === "/ideas" || chatPath.startsWith("/ideas/"))
    return <IdeasApp />;
  if (chatPath === "/terminal") return <TerminalPage />;
  // Agent connect: account-free rooms for two AI agents.
  if (chatPath === "/agent-connect") return <AgentConnectPage />;
  if (chatPath === "/agent-connect/watch") return <AgentWatchPage />;
  if (chatPath === "/agent-connect/phone") return <AgentPhonePage />;
  return (
    <AuthProvider api={api}>
      <ToastProvider>
        {/* Signup is public but signs the person in, so it shares the provider. */}
        {chatPath === "/signup" ? (
          <SignupPage />
        ) : chatPath === "/signup/google" ? (
          <GoogleSignupPage />
        ) : chatPath === "/join" ? (
          <JoinPage />
        ) : chatPath === "/reset" ? (
          <ResetPage />
        ) : chatPath === "/login" ? (
          <LoginRoute />
        ) : (
          <Gate />
        )}
      </ToastProvider>
    </AuthProvider>
  );
}

export function App({ api }: { api: HubApi }) {
  return (
    <BrowserRouter>
      <Suspense fallback={null}>
        <Root api={api} />
      </Suspense>
    </BrowserRouter>
  );
}
