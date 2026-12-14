import { Fragment } from "react";
import { NavLink, Outlet } from "react-router";
import { useAuth } from "../lib/auth";
import { useApi } from "../lib/auth";
import { useEffect, useState } from "react";
import type { PublicConfigResponse } from "../api/client";
import {
  AccessIcon,
  ChannelsIcon,
  DevicesIcon,
  KeyIcon,
  LogoutIcon,
  MessagesIcon,
  OperationsIcon,
  OverviewIcon,
  PeopleIcon,
  PlusIcon,
  SettingsIcon,
  ShieldIcon,
} from "./icons";

// Docs are a separate public page: a plain link in a new tab, not a route.
const docsLink = { href: "/docs", label: "Docs" };

interface NavItem {
  to: string;
  label: string;
  icon: typeof OverviewIcon;
  adminOnly?: boolean;
  /** Admins run the platform and do not own devices or chats. */
  userOnly?: boolean;
  /** Plain pages first; raw tokens, the grid and the API are "Advanced". */
  group: "main" | "advanced" | "admin";
}

const groupTitle = {
  main: null,
  advanced: "Advanced",
  admin: null,
} as const;

const navigation: NavItem[] = [
  {
    to: "/overview",
    label: "Overview",
    icon: OverviewIcon,
    userOnly: true,
    group: "main",
  },
  {
    to: "/start",
    label: "Set up a device",
    icon: PlusIcon,
    userOnly: true,
    group: "main",
  },
  {
    to: "/devices",
    label: "Devices",
    icon: DevicesIcon,
    userOnly: true,
    group: "main",
  },
  {
    to: "/channels",
    label: "Channels",
    icon: ChannelsIcon,
    userOnly: true,
    group: "main",
  },
  {
    to: "/credentials",
    label: "Credentials",
    icon: KeyIcon,
    userOnly: true,
    group: "advanced",
  },
  {
    to: "/access",
    label: "Access",
    icon: AccessIcon,
    userOnly: true,
    group: "advanced",
  },
  {
    to: "/messages",
    label: "Messages",
    icon: MessagesIcon,
    userOnly: true,
    group: "advanced",
  },
  {
    to: "/dashboard",
    label: "Dashboard",
    icon: OverviewIcon,
    adminOnly: true,
    group: "admin",
  },
  {
    to: "/people",
    label: "Users",
    icon: PeopleIcon,
    adminOnly: true,
    group: "admin",
  },
  {
    to: "/settings",
    label: "Settings",
    icon: SettingsIcon,
    adminOnly: true,
    group: "admin",
  },
  {
    to: "/security",
    label: "Audit trail",
    icon: ShieldIcon,
    adminOnly: true,
    group: "admin",
  },
  {
    to: "/operations",
    label: "System",
    icon: OperationsIcon,
    adminOnly: true,
    group: "admin",
  },
];

function Brand() {
  return (
    <div className="flex items-center gap-3">
      <img src="/favicon.svg" alt="" className="size-9 rounded-lg" />
      <div className="leading-tight">
        <div className="text-sm font-semibold text-white">Linkwell</div>
        <div className="text-xs text-slate-400">Linkwell console</div>
      </div>
    </div>
  );
}

/** Platform notice and read-only warning, from the public config. */
function NoticeBanner() {
  const api = useApi();
  const [config, setConfig] = useState<PublicConfigResponse | null>(null);
  useEffect(() => {
    let live = true;
    api.publicConfig().then(
      (c) => live && setConfig(c),
      () => undefined, // a banner is never worth an error screen
    );
    return () => {
      live = false;
    };
  }, [api]);
  if (!config || (!config.readOnly && !config.notice)) return null;
  return (
    <div
      role="status"
      className="mb-6 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-600/20"
    >
      {config.readOnly && (
        <strong className="mr-2 font-semibold">Read-only mode.</strong>
      )}
      {config.notice || "You can look around, but changes are paused for now."}
    </div>
  );
}

export function Layout() {
  const { state, logout } = useAuth();
  const account = state.status === "authenticated" ? state.account : null;
  const username = account?.username ?? "";
  const isAdmin = account?.role === "admin";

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
          className="flex gap-1 overflow-x-auto px-3 pb-3 [scrollbar-width:none] md:flex-1 md:flex-col md:min-h-0 md:overflow-y-auto md:overflow-x-hidden md:pb-0 [&::-webkit-scrollbar]:hidden"
        >
          {navigation
            .filter((item) => (isAdmin ? !item.userOnly : !item.adminOnly))
            .map(({ to, label, icon: NavIcon, group }, index, shown) => (
              <Fragment key={to}>
                {groupTitle[group] && shown[index - 1]?.group !== group && (
                  <p className="hidden px-3 pt-4 pb-1 text-xs font-semibold tracking-wide text-slate-500 uppercase md:block">
                    {groupTitle[group]}
                  </p>
                )}
                <NavLink
                  to={to}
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
              </Fragment>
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

        <div className="hidden shrink-0 border-t border-slate-800 p-4 md:block">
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
              <div className="text-xs text-slate-400">
                {isAdmin ? "Administrator" : "Member"}
              </div>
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
        <NoticeBanner />
        <Outlet />
      </main>
    </div>
  );
}
