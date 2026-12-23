import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  type ComponentType,
  type CSSProperties,
  type LazyExoticComponent,
} from "react";
import { Link, Navigate, useLocation } from "react-router";
import "./kit.css";
import { Gallery } from "./Gallery";
import { ideas } from "./ideas";
import type { Idea } from "./types";

/** One download per idea page, found by folder. */
const pages = Object.fromEntries(
  Object.entries(
    import.meta.glob<{ default: ComponentType }>("./*/Page.tsx"),
  ).map(([path, load]) => [path.split("/")[1]!, lazy(load)]),
) as Record<string, LazyExoticComponent<ComponentType>>;

const colors = ({ bg, ink, accent }: Idea["colors"]) =>
  ({ "--bg": bg, "--ink": ink, "--accent": accent }) as CSSProperties;

function IdeaPage({ idea }: { idea: Idea }) {
  const Page = pages[idea.id]!;
  const main = useRef<HTMLElement>(null);
  const next = ideas[(ideas.indexOf(idea) + 1) % ideas.length]!;
  useEffect(() => {
    document.title = `${idea.title} · Linkwell project ideas`;
    window.scrollTo({ top: 0, behavior: "instant" });
    // Coming from another idea, the keyboard and screen reader start here.
    main.current?.focus({ preventScroll: true });
  }, [idea]);
  return (
    <div className="idea" data-idea={idea.id} style={colors(idea.colors)}>
      <header className="idea-bar">
        <a href="/">Linkwell</a>
        <Link to="/ideas">All ideas</Link>
      </header>
      <main ref={main} tabIndex={-1} className="idea-main">
        <Suspense fallback={null}>
          <Page />
        </Suspense>
      </main>
      <Link
        to={`/ideas/${next.id}`}
        className="idea-next"
        style={colors(next.colors)}
      >
        <span>Next idea</span>
        <strong>{next.title}</strong>
      </Link>
    </div>
  );
}

/** /ideas and /ideas/<id>. Public: no session, no API calls. */
export function IdeasApp() {
  const path = useLocation().pathname.replace(/\/$/, "");
  const id = path.split("/")[2];
  if (!id) return <Gallery />;
  const idea = ideas.find((i) => i.id === id);
  if (!idea || !pages[id]) return <Navigate to="/ideas" replace />;
  return <IdeaPage key={id} idea={idea} />;
}
