import { useEffect } from "react";
import "./home.css";
import { HomeHeader } from "./HomeHeader";
import { ScrollLoop } from "./ScrollLoop";
import { AgentsScene } from "./scenes/Agents";
import { BuildScene } from "./scenes/Build";
import { CallScene } from "./scenes/Call";
import { FeaturesScene } from "./scenes/Features";
import { FinaleScene } from "./scenes/Finale";
import { HeroScene } from "./scenes/Hero";
import { JourneyScene } from "./scenes/Journey";
import { MobileScene } from "./scenes/Mobile";
import { SecurityScene } from "./scenes/Security";
import { TerminalScene } from "./scenes/Terminal";
import { UsesScene } from "./scenes/Uses";

const scrollKey = "home-scroll";
// Storage can be blocked; then the page just opens at the top.
function saveScroll() {
  try {
    sessionStorage.setItem(scrollKey, String(window.scrollY));
  } catch {
    /* nothing to do */
  }
}
function readScroll(): number | null {
  try {
    const value = sessionStorage.getItem(scrollKey);
    return value === null ? null : Number(value);
  } catch {
    return null;
  }
}

/** The public home page (`/`): one message, followed through eleven scenes. */
export function HomePage() {
  useEffect(() => {
    document.title =
      "Linkwell · A private message hub for devices and AI agents";
    // The page renders after load, so the browser's own scroll restore and
    // jump to #id both missed.
    const [nav] = performance.getEntriesByType?.("navigation") ?? [];
    const type = (nav as PerformanceNavigationTiming | undefined)?.type;
    const saved = readScroll();
    const id = window.location.hash.slice(1);
    if (saved !== null && (type === "reload" || type === "back_forward"))
      window.scrollTo({ top: saved, behavior: "instant" });
    else if (id)
      document.getElementById(id)?.scrollIntoView?.({ behavior: "instant" });
    window.addEventListener("pagehide", saveScroll);
    return () => window.removeEventListener("pagehide", saveScroll);
  }, []);

  return (
    <div className="home">
      <HomeHeader />
      <main>
        <HeroScene />
        <AgentsScene />
        <JourneyScene />
        <UsesScene />
        <MobileScene />
        <CallScene />
        <TerminalScene />
        <BuildScene />
        <SecurityScene />
        <FeaturesScene />
        <FinaleScene />
      </main>
      <ScrollLoop />
    </div>
  );
}
