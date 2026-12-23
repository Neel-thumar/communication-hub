import {
  Component,
  lazy,
  startTransition,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type LazyExoticComponent,
  type ReactNode,
} from "react";
import type { Idea } from "./types";

const loaders = Object.fromEntries(
  Object.entries(
    import.meta.glob<{ default: ComponentType }>("./*/Cover.tsx"),
  ).map(([path, load]) => [path.split("/")[1]!, load]),
);
const covers = Object.fromEntries(
  Object.entries(loaders).map(([id, load]) => [id, lazy(load)]),
) as Record<string, LazyExoticComponent<ComponentType>>;

/** Starts the download, so that turning a page doesn't show an empty one. */
export function warmUp(id: string) {
  loaders[id]?.().catch(() => undefined);
}

/** A cover that is missing or broken must not take the page with it. */
class Safe extends Component<
  { children: ReactNode; instead: ReactNode },
  { broken: boolean }
> {
  override state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  override render() {
    return this.state.broken ? this.props.instead : this.props.children;
  }
}

/** Stands in for a picture: the idea's own colours, and a sun or a moon. */
function Blank({ idea }: { idea: Idea }) {
  const { bg, accent, ink } = idea.colors;
  return (
    <svg
      viewBox="0 0 400 300"
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <path d="M0 0h400v300H0z" fill={bg} />
      <circle cx="200" cy="138" r="58" fill={accent} />
      <path d="M0 214q100-34 200 0t200 0v86H0z" fill={ink} opacity="0.35" />
    </svg>
  );
}

export function CoverArt({ idea }: { idea: Idea }) {
  const Art = covers[idea.id];
  const blank = <Blank idea={idea} />;
  if (!Art) return blank;
  return (
    <Safe key={idea.id} instead={blank}>
      <Suspense fallback={blank}>
        <Art />
      </Suspense>
    </Safe>
  );
}

/** Loads and draws the cover only once it comes near the screen. */
export function LateCover({ idea }: { idea: Idea }) {
  const box = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(
    () => typeof IntersectionObserver === "undefined",
  );
  useEffect(() => {
    if (near || !box.current) return;
    const io = new IntersectionObserver(
      (entries) => {
        // Drawing a cover takes a moment, and must not hold up the scrolling.
        if (entries.some((e) => e.isIntersecting))
          startTransition(() => setNear(true));
      },
      { rootMargin: "500px 0px" },
    );
    io.observe(box.current);
    return () => io.disconnect();
  }, [near]);
  return (
    <span ref={box} className="gy-art">
      {near ? <CoverArt idea={idea} /> : <Blank idea={idea} />}
    </span>
  );
}
