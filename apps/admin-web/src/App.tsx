import { BrowserRouter, Navigate, Route, Routes } from "react-router";
import type { HubApi } from "./api/client";
import { Layout } from "./components/Layout";
import { Button } from "./components/ui";
import { AuthProvider, useAuth } from "./lib/auth";
import { ToastProvider } from "./lib/toast";
import { ChannelsPage } from "./pages/ChannelsPage";
import { CredentialsPage } from "./pages/CredentialsPage";
import { DevicesPage } from "./pages/DevicesPage";
import { LoginPage } from "./pages/LoginPage";
import { MessagesPage } from "./pages/MessagesPage";
import { OverviewPage } from "./pages/OverviewPage";
import { OperationsPage } from "./pages/OperationsPage";
import { SecurityPage } from "./pages/SecurityPage";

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

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<OverviewPage />} />
        <Route path="devices" element={<DevicesPage />} />
        <Route path="credentials" element={<CredentialsPage />} />
        <Route path="channels" element={<ChannelsPage />} />
        <Route path="messages" element={<MessagesPage />} />
        <Route path="security" element={<SecurityPage />} />
        <Route path="operations" element={<OperationsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export function App({ api }: { api: HubApi }) {
  return (
    <BrowserRouter>
      <AuthProvider api={api}>
        <ToastProvider>
          <Gate />
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
