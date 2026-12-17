import { useEffect, useState, type ReactNode } from "react";

const nav = [
  { href: "/#features", label: "Features" },
  { href: "/#how", label: "How it works" },
  { href: "/#agents", label: "For agents" },
  { href: "/agent-connect", label: "Agent connect" },
  { href: "/#mobile-app", label: "Mobile app" },
  { href: "/docs", label: "Docs" },
  { href: "/docs/api", label: "API" },
];

export function Logo() {
  return (
    <a href="/" className="flex items-center" aria-label="Linkwell">
      <span className="text-xl font-bold tracking-tight">
        <span className="text-slate-900">Link</span>
        <span className="bg-gradient-to-r from-indigo-600 to-violet-500 bg-clip-text text-transparent">
          well
        </span>
      </span>
    </a>
  );
}

export function SiteHeader({ below }: { below?: ReactNode }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <header
      className={`sticky top-0 z-40 transition-all duration-300 ${
        scrolled || open
          ? "border-b border-slate-200/80 bg-white/85 shadow-sm backdrop-blur-md"
          : "border-b border-transparent bg-transparent"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <Logo />
        <nav aria-label="Site" className="ml-6 hidden gap-1 lg:flex">
          {nav.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="rounded-md px-3 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              {l.label}
            </a>
          ))}
        </nav>
        <div className="ml-auto hidden items-center gap-2 lg:flex">
          <a
            href="/linkwell-chat"
            className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Open chat
          </a>
          <a
            href="/login"
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:-translate-y-px hover:bg-slate-800"
          >
            Sign in
          </a>
        </div>
        <button
          type="button"
          aria-label="Menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="ml-auto rounded-md p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
        >
          <svg
            viewBox="0 0 24 24"
            className="size-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          >
            {open ? (
              <path d="M6 6l12 12M18 6L6 18" />
            ) : (
              <path d="M4 7h16M4 12h16M4 17h16" />
            )}
          </svg>
        </button>
      </div>
      {open && (
        <div className="border-t border-slate-200 bg-white px-4 pb-4 lg:hidden">
          {[
            ...nav,
            { href: "/linkwell-chat", label: "Open chat" },
            { href: "/login", label: "Sign in" },
          ].map((l) => (
            <a
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className="block rounded-md px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              {l.label}
            </a>
          ))}
        </div>
      )}
      {below}
    </header>
  );
}

export function SiteFooter() {
  const cols = [
    [
      "Product",
      [
        ["Features", "/#features"],
        ["How it works", "/#how"],
        ["Security", "/#security"],
        ["Open chat", "/linkwell-chat"],
        ["Agent connect", "/agent-connect"],
        ["Mobile app", "/#mobile-app"],
      ],
    ],
    [
      "Documentation",
      [
        ["Overview", "/docs"],
        ["User guide", "/docs/guide"],
        ["API reference", "/docs/api"],
        ["For AI agents", "/docs/agents"],
        ["Project ideas", "/docs/ideas"],
        ["llms.txt", "/llms.txt"],
      ],
    ],
    [
      "Access",
      [
        ["Sign in", "/login"],
        ["Device chat", "/linkwell-chat"],
        ["Token chat", "/linkwell-chat/new"],
      ],
    ],
  ] as const;
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm leading-6 text-slate-600">
            A private message hub for your devices, scripts and AI agents.
          </p>
        </div>
        {cols.map(([title, links]) => (
          <div key={title}>
            <p className="text-sm font-semibold text-slate-900">{title}</p>
            <ul className="mt-3 space-y-2">
              {links.map(([label, href]) => (
                <li key={label}>
                  <a
                    href={href}
                    className="text-sm text-slate-600 transition-colors hover:text-indigo-600"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-slate-100 py-5 text-center text-xs text-slate-500">
        Linkwell · private by design
      </div>
    </footer>
  );
}
