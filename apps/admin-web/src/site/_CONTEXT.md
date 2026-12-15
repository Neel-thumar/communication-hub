# apps/admin-web/src/site

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: The public marketing home page (`/`) and the shared site header/footer, also used by the docs.

## Files

### LandingPage.tsx

- Does: Hero (a "NEW · Agent connect" pill and "Connect two AI agents" as the primary button) with animated background and `LiveDemo`, the `AgentConnectFeature` section, stats, features, how-it-works with code tabs, AI-agents, security, docs links (five cards, incl. Project ideas), CTA.
- Careful: Static copy; keep claims (limits, scopes) in line with the README and `src/docs/`. Sign-in links go to `/login` (the one sign-in page).

### AgentConnectFeature.tsx

- Does: The headline feature section (`#agent-connect`, right after the hero): dark gradient card with the pitch, three steps, "Connect two agents now" (to `/agent-connect`) and "How it works" (to `/docs/agents#connect`), plus a static illustration of two agents talking in a room.
- Careful: Agent connect is the product's lead feature (owner's call, 2026-12-15): keep it first on the page. It is for ANY two agents; never pitch it as one use case (prod/dev was only the owner's first example). Show a range (the `uses` chips); the illustration is just one sample. Static copy; keep claims (one-time links, rooms delete themselves) true to the API.

### LiveDemo.tsx

- Does: Hero stack of 4 use-case channels (data centre, healthcare, logistics, agriculture), each with its own accent. The front card types its messages, holds, then flies off and rejoins at the back; a click or a dot rotates at once.
- How: One timer drives typing and rotation. It pauses off screen or in a hidden tab, and hover/focus holds a finished card. Under reduced motion: full conversations, no auto-rotate, clicks still swap.
- Careful: Tailwind v4 moves cards with the separate `translate`/`rotate`/`scale` properties, so transitions must list those (not `transform`) or the motion snaps. The flying card uses the `card-cycle` keyframes in `index.css` (invisible while it changes place); a waiting card shows only `PREVIEW` lines so promotion never changes its content; clicks during a rotation are ignored. Keep `CYCLE_MS` equal to the keyframe duration.
- Careful: Animate only `transform`/`opacity` (slot classes) to stay on the compositor; keep accent classes as full literal strings for Tailwind. Inactive cards render static.

### SiteShell.tsx

- Exposes: `SiteHeader` (sticky, blur on scroll, mobile menu; nav includes Agent connect), `SiteFooter`, `Logo`.

### motion.tsx

- Exposes: `Reveal` (scroll fade-up), `Spotlight` (pointer-follow card), `CountUp`, `useInView`.
- Careful: CSS lives in `src/index.css` (`.reveal`, `.spotlight`, keyframes). Under CSP `style-src 'self'` only CSSOM style changes work (React `style` props and `setProperty` are fine; never inline `<style>` or HTML `style=""`).

## Decisions

- 2026-12-13 No animation library: CSS transitions plus IntersectionObserver keep the bundle small; every effect honours `prefers-reduced-motion`.
