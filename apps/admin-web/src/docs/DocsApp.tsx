import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigationType,
} from "react-router";
import { Access } from "./Access";
import { AgentsDoc } from "./AgentsDoc";
import { ApiGroup } from "./ApiGroup";
import { ApiIndex } from "./ApiIndex";
import "./docs.css";
import { Encryption } from "./Encryption";
import { Errors } from "./Errors";
import { Find } from "./Find";
import { FirstMessage } from "./FirstMessage";
import { GuideDoc } from "./GuideDoc";
import { Live } from "./Live";
import { newAddress } from "./moved";
import { ReadReply } from "./ReadReply";
import { groups, pages, type DocPage } from "./pages";
import { callGroups } from "./reference";

/** The section being read, for the menu. */
function useReading(page: DocPage | undefined) {
  const [reading, setReading] = useState("");
  useEffect(() => {
    if (!page || typeof IntersectionObserver === "undefined") return;
    const seen = new Set<string>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) seen.add(entry.target.id);
          else seen.delete(entry.target.id);
        }
        setReading(page.sections.find(([id]) => seen.has(id))?.[0] ?? "");
      },
      { rootMargin: "-80px 0px -60% 0px" },
    );
    for (const [id] of page.sections) {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, [page]);
  return reading;
}

/**
 * Brings the reader to the #section, also on a fresh load: the browser looks
 * for it before React has drawn the page, so it would stay at the top.
 */
function useArrive(moving: boolean) {
  const { pathname, hash, key } = useLocation();
  const how = useNavigationType();
  const lastPath = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (moving) return; // an old address; the new one comes next
    const fresh = lastPath.current === null;
    const changed = lastPath.current !== pathname;
    lastPath.current = pathname;
    const id = decodeURIComponent(hash.slice(1));
    const go = (behavior: ScrollBehavior) =>
      document.getElementById(id)?.scrollIntoView?.({ behavior });
    if (!id) {
      // Back and forward keep the place the browser remembers.
      if (changed && how !== "POP")
        window.scrollTo({ top: 0, behavior: "instant" });
      if (changed && !fresh)
        document.getElementById("docs-main")?.focus({ preventScroll: true });
      return;
    }
    go(changed ? "instant" : "auto");
    if (!fresh) return;
    // The font can move everything a little; correct once, unless they left.
    let left = false;
    let settled = false;
    const leave = () => (left = true);
    addEventListener("wheel", leave, { once: true, passive: true });
    addEventListener("touchmove", leave, { once: true, passive: true });
    addEventListener("keydown", leave, { once: true });
    // A frame later, because loading only starts once text is laid out.
    const frame = requestAnimationFrame(() => {
      void document.fonts?.ready.then(() => {
        if (left) return;
        settled = true;
        go("instant");
      });
    });
    return () => {
      left = true;
      cancelAnimationFrame(frame);
      // Not corrected yet (React runs effects twice in development): start over.
      if (!settled) lastPath.current = null;
      removeEventListener("wheel", leave);
      removeEventListener("touchmove", leave);
      removeEventListener("keydown", leave);
    };
  }, [pathname, hash, key, how, moving]);
}

function Menu({ page, onGo }: { page: DocPage | undefined; onGo: () => void }) {
  const reading = useReading(page);
  return (
    <nav aria-label="Documentation">
      {groups.map((group) => (
        <div key={group.name} className="d-menu-group">
          <p>{group.name}</p>
          <ul>
            {group.pages.map((p) => {
              // One group of calls belongs under "All endpoints".
              const inside =
                p.path === "/docs/api" && page?.path.startsWith("/docs/api/");
              return (
                <li key={p.path}>
                  <Link
                    to={p.path}
                    aria-current={
                      p === page ? "page" : inside ? "true" : undefined
                    }
                    onClick={onGo}
                  >
                    {p.menu}
                  </Link>
                  {page && (p === page || inside) && (
                    <ul className="d-menu-sections">
                      {page.sections.map(([id, title]) => (
                        <li key={id}>
                          <Link
                            to={`#${id}`}
                            aria-current={reading === id ? "true" : undefined}
                            onClick={onGo}
                          >
                            {title}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <div className="d-menu-group d-menu-more">
        <ul>
          <li>
            <a href="/ideas">Project ideas</a>
          </li>
          <li>
            <a href="/llms.txt">llms.txt, for AI agents</a>
          </li>
          <li className="d-phone-only">
            <a href="/linkwell-chat">Open chat</a>
          </li>
        </ul>
      </div>
    </nav>
  );
}

/** Public documentation: no session and no API calls. */
export function DocsApp() {
  const { pathname, hash } = useLocation();
  const path = pathname.replace(/\/$/, "") || "/docs";
  const page = pages.find((p) => p.path === path);
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const moved = newAddress(path, hash);
  useArrive(moved !== null);

  useEffect(() => {
    document.title = `${page?.title ?? "Docs"} · Linkwell docs`;
  }, [page]);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      menuButton.current?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  if (moved) return <Navigate to={moved} replace />;

  return (
    <div className="docs">
      <a className="d-skip" href="#docs-main">
        Skip to the text
      </a>
      <header className="d-head">
        <a href="/" className="d-logo">
          Linkwell
        </a>
        <Link to="/docs" className="d-head-docs">
          Docs
        </Link>
        <Find />
        <a href="/linkwell-chat" className="d-head-link">
          Open chat
        </a>
        <a href="/login" className="d-head-link">
          Sign in
        </a>
        <button
          ref={menuButton}
          type="button"
          className="d-menu-open"
          aria-expanded={open}
          aria-controls="docs-menu"
          onClick={() => setOpen(!open)}
        >
          {open ? "Close" : "Menu"}
        </button>
      </header>
      <div className="d-body">
        <aside id="docs-menu" data-open={open || undefined}>
          <Menu page={page} onGo={() => setOpen(false)} />
        </aside>
        <main id="docs-main" tabIndex={-1} key={path}>
          <Routes>
            <Route path="/docs" element={<FirstMessage />} />
            <Route path="/docs/read" element={<ReadReply />} />
            <Route path="/docs/access" element={<Access />} />
            <Route path="/docs/live" element={<Live />} />
            <Route path="/docs/encryption" element={<Encryption />} />
            <Route path="/docs/guide" element={<GuideDoc />} />
            <Route path="/docs/api" element={<ApiIndex />} />
            {callGroups.map((group) => (
              <Route
                key={group.slug}
                path={`/docs/api/${group.slug}`}
                element={<ApiGroup group={group} />}
              />
            ))}
            <Route path="/docs/errors" element={<Errors />} />
            <Route path="/docs/agents" element={<AgentsDoc />} />
            <Route
              path="/docs/api/*"
              element={<Navigate to="/docs/api" replace />}
            />
            <Route path="*" element={<Navigate to="/docs" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}
