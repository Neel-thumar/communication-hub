import { NavLink, Outlet } from "react-router";
import { useAuth } from "../lib/auth";
import {
  AccessIcon,
  ChannelsIcon,
  DevicesIcon,
  KeyIcon,
  LogoutIcon,
  MessagesIcon,
  OperationsIcon,
  OverviewIcon,
  ShieldIcon,
} from "./icons";

// Docs are a separate public page: a plain link in a new tab, not a route.
const docsLink = { href: "/docs", label: "Docs" };

const navigation = [
  { to: "/", label: "Overview", icon: OverviewIcon, end: true },
  { to: "/devices", label: "Devices", icon: DevicesIcon },
  { to: "/credentials", label: "Credentials", icon: KeyIcon },
  { to: "/channels", label: "Channels", icon: ChannelsIcon },
  { to: "/access", label: "Access", icon: AccessIcon },
  { to: "/messages", label: "Messages", icon: MessagesIcon },
  { to: "/security", label: "Security", icon: ShieldIcon },
  { to: "/operations", label: "Operations", icon: OperationsIcon },
];

function Brand() {
  return (
    <div className="flex items-center gap-3">
      <img src="/favicon.svg" alt="" className="size-9 rounded-lg" />
      <div className="leading-tight">
        <div className="text-sm font-semibold text-white">
          Communication Hub
        </div>
        <div className="text-xs text-slate-400">Admin console</div>
      </div>
    </div>
  );
}

export function Layout() {
  const { state, logout } = useAuth();
  const username = state.status === "authenticated" ? state.admin.username : "";

  return (
    <div className="min-h-screen md:pl-64">
      <aside className="bg-slate-900 md:fixed md:inset-y-0 md:left-0 md:flex md:w-64 md:flex-col">
        <div className="flex items-center justify-between px-5 py-4 md:py-6">
          <Brand />
          <div className="md:hidden">
            <button
              type="button"
              onClick={logout}
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-200 ring-1 ring-slate-600 transition-colors hover:bg-slate-800"
            >
              Sign out
            </button>
          </div>
        </div>

        <nav
          aria-label="Main"
          className="flex gap-1 overflow-x-auto px-3 pb-3 [scrollbar-width:none] md:flex-1 md:flex-col md:overflow-visible md:pb-0 [&::-webkit-scrollbar]:hidden"
        >
          {navigation.map(({ to, label, icon: NavIcon, end }) => (
            <NavLink
              key={to}
              to={to}
              {...(end && { end: true })}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
                  isActive
                    ? "bg-slate-800 text-white"
                    : "text-slate-300 hover:bg-slate-800/60 hover:text-white"
                }`
              }
            >
              <NavIcon />
              {label}
            </NavLink>
          ))}
          <a
            href={docsLink.href}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap text-slate-300 transition-colors hover:bg-slate-800/60 hover:text-white"
          >
            <MessagesIcon />
            {docsLink.label}
          </a>
        </nav>

        <div className="hidden border-t border-slate-800 p-4 md:block">
          <div className="mb-3 flex items-center gap-3">
            <div
              aria-hidden="true"
              className="flex size-9 items-center justify-center rounded-full bg-indigo-500/20 text-sm font-semibold text-indigo-200 uppercase"
            >
              {username.slice(0, 1)}
            </div>
            <div className="min-w-0 leading-tight">
              <div className="truncate text-sm font-medium text-white">
                {username}
              </div>
              <div className="text-xs text-slate-400">Administrator</div>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <LogoutIcon />
            Sign out
          </button>
        </div>
      </aside>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 md:py-10 lg:px-8">
        <Outlet />
      </main>
    </div>
  );
}
