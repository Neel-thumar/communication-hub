import { useEffect, useState } from "react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router";
import { SiteFooter, SiteHeader } from "../site/SiteShell";
import { AgentsDoc } from "./AgentsDoc";
import { ApiDoc } from "./ApiDoc";
import { GuideDoc } from "./GuideDoc";
import { IdeasDoc } from "./IdeasDoc";
import { OverviewDoc } from "./OverviewDoc";

const pages = [
  { to: "/docs", label: "Getting started", hint: "Concepts and quick start" },
  { to: "/docs/guide", label: "User guide", hint: "Console and chat pages" },
  {
    to: "/docs/api",
    label: "API reference",
    hint: "Endpoints, frames, errors",
  },
  {
    to: "/docs/agents",
    label: "For AI agents",
    hint: "Prompts and reply loops",
  },
  {
    to: "/docs/ideas",
    label: "Project ideas",
    hint: "What to build, with prompts",
  },
];

type Heading = { id: string; text: string };

/** Section headings of the rendered page, for the sidebar and scroll-spy. */
function useHeadings(path: string) {
  const [headings, setHeadings] = useState<Heading[]>([]);
  const [active, setActive] = useState("");
  useEffect(() => {
    const els = Array.from(
      document.querySelectorAll<HTMLElement>("main section[id]"),
    );
    // Deferred so the page has rendered before the headings are read.
    const frame = requestAnimationFrame(() => {
      setHeadings(
        els.map((el) => ({
          id: el.id,
          text: el.querySelector("h2")?.textContent ?? el.id,
        })),
      );
      setActive(els[0]?.id ?? "");
    });
    if (typeof IntersectionObserver === "undefined")
      return () => cancelAnimationFrame(frame);
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.find((e) => e.isIntersecting);
        if (hit) setActive(hit.target.id);
      },
      { rootMargin: "-90px 0px -65% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => {
      cancelAnimationFrame(frame);
      io.disconnect();
    };
  }, [path]);
  return { headings, active };
}

/** Public documentation: no admin session, no API calls. */
export function DocsApp() {
  const { pathname } = useLocation();
  const path = pathname.replace(/\/$/, "") || "/docs";
  const { headings, active } = useHeadings(path);
  const index = Math.max(
    0,
    pages.findIndex((p) => p.to === path),
  );
  const prev = pages[index - 1];
  const next = pages[index + 1];

  useEffect(() => {
    document.title = `${pages[index]?.label ?? "Docs"} · Linkwell docs`;
    window.scrollTo(0, 0);
  }, [index]);

  return (
    <div className="min-h-screen bg-white">
      <SiteHeader />
      <div className="mx-auto grid max-w-6xl gap-10 px-4 pt-8 sm:px-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside className="lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto">
          <nav aria-label="Documentation" className="space-y-1">
            {pages.map((p) => {
              const current = p.to === pages[index]?.to;
              return (
                <div key={p.to}>
                  <Link
                    to={p.to}
                    aria-current={current ? "page" : undefined}
                    className={`block rounded-lg px-3 py-2 transition-colors ${
                      current
                        ? "bg-indigo-50 text-indigo-700"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    <span className="block text-sm font-semibold">
                      {p.label}
                    </span>
                    <span className="block text-xs text-slate-500">
                      {p.hint}
                    </span>
                  </Link>
                  {current && headings.length > 0 && (
                    <ul className="my-1 ml-3 animate-pop-in border-l border-slate-200">
                      {headings.map((h) => (
                        <li key={h.id}>
                          <a
                            href={`#${h.id}`}
                            className={`-ml-px block border-l py-1 pl-4 text-[13px] transition-colors ${
                              active === h.id
                                ? "border-indigo-600 font-medium text-indigo-700"
                                : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"
                            }`}
                          >
                            {h.text}
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </nav>
          <a
            href="/llms.txt"
            className="mt-4 block rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-600 transition hover:border-indigo-400 hover:text-indigo-700"
          >
            Machine-readable: <span className="font-mono">/llms.txt</span>
          </a>
        </aside>

        <main key={path} className="min-w-0 animate-pop-in pb-20">
          <Routes>
            <Route path="/docs" element={<OverviewDoc />} />
            <Route path="/docs/guide" element={<GuideDoc />} />
            <Route path="/docs/api" element={<ApiDoc />} />
            <Route path="/docs/agents" element={<AgentsDoc />} />
            <Route path="/docs/ideas" element={<IdeasDoc />} />
            <Route path="*" element={<Navigate to="/docs" replace />} />
          </Routes>
          <div className="mt-16 grid gap-4 border-t border-slate-200 pt-8 sm:grid-cols-2">
            {prev ? (
              <Link
                to={prev.to}
                className="group rounded-xl border border-slate-200 p-4 transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
              >
                <span className="text-xs text-slate-500">← Previous</span>
                <span className="mt-1 block text-sm font-semibold text-slate-900">
                  {prev.label}
                </span>
              </Link>
            ) : (
              <span />
            )}
            {next && (
              <Link
                to={next.to}
                className="group rounded-xl border border-slate-200 p-4 text-right transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
              >
                <span className="text-xs text-slate-500">Next →</span>
                <span className="mt-1 block text-sm font-semibold text-slate-900">
                  {next.label}
                </span>
              </Link>
            )}
          </div>
        </main>
      </div>
      <SiteFooter />
    </div>
  );
}
