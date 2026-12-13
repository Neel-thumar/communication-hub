import { NavLink, Navigate, Route, Routes } from "react-router";
import { AgentsDoc } from "./AgentsDoc";
import { ApiDoc } from "./ApiDoc";
import { GuideDoc } from "./GuideDoc";
import { OverviewDoc } from "./OverviewDoc";

const links = [
  { to: "/docs", label: "Overview", end: true },
  { to: "/docs/guide", label: "User guide" },
  { to: "/docs/api", label: "API reference" },
  { to: "/docs/agents", label: "For AI agents" },
];

/** Public documentation: no admin session, no API calls. */
export function DocsApp() {
  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <a href="/docs" className="flex items-center gap-2">
            <img src="/favicon.svg" alt="" className="size-7 rounded-md" />
            <span className="text-sm font-semibold text-slate-900">
              Communication Hub docs
            </span>
          </a>
          <nav aria-label="Documentation" className="flex flex-wrap gap-1">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end ?? false}
                className={({ isActive }) =>
                  `rounded-md px-3 py-1.5 text-sm font-medium ${
                    isActive
                      ? "bg-indigo-50 text-indigo-700"
                      : "text-slate-600 hover:bg-slate-100"
                  }`
                }
              >
                {l.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex gap-3 text-sm">
            <a className="text-slate-600 hover:underline" href="/commut-chat">
              Chat
            </a>
            <a className="text-slate-600 hover:underline" href="/">
              Admin console
            </a>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-24 pt-10">
        <Routes>
          <Route path="/docs" element={<OverviewDoc />} />
          <Route path="/docs/guide" element={<GuideDoc />} />
          <Route path="/docs/api" element={<ApiDoc />} />
          <Route path="/docs/agents" element={<AgentsDoc />} />
          <Route path="*" element={<Navigate to="/docs" replace />} />
        </Routes>
      </main>
    </div>
  );
}
