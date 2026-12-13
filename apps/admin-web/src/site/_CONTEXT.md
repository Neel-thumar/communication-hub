# apps/admin-web/src/site

> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: The public marketing home page (`/`) and the shared site header/footer, also used by the docs.

## Files

### LandingPage.tsx

- Does: Hero with animated background and `LiveDemo`, stats, features, how-it-works with code tabs, AI-agents, security, docs links (five cards, incl. Project ideas), CTA.
- Careful: Static copy; keep claims (limits, scopes) in line with the README and `src/docs/`. Sign-in links go to `/login` (the one sign-in page).

### LiveDemo.tsx

- Does: Hero stack of 4 use-case channels (data centre, healthcare, logistics, agriculture), each with its own accent. The front card types its messages, holds, then flies off and rejoins at the back; a click or a dot rotates at once.
- How: One timer drives typing and rotation. It pauses off screen or in a hidden tab, and hover/focus holds a finished card. Under reduced motion: full conversations, no auto-rotate, clicks still swap.
- Careful: Tailwind v4 moves cards with the separate `translate`/`rotate`/`scale` properties, so transitions must list those (not `transform`) or the motion snaps. The flying card uses the `card-cycle` keyframes in `index.css` (invisible while it changes place); a waiting card shows only `PREVIEW` lines so promotion never changes its content; clicks during a rotation are ignored. Keep `CYCLE_MS` equal to the keyframe duration.
- Careful: Animate only `transform`/`opacity` (slot classes) to stay on the compositor; keep accent classes as full literal strings for Tailwind. Inactive cards render static.

### SiteShell.tsx

- Exposes: `SiteHeader` (sticky, blur on scroll, mobile menu), `SiteFooter`, `Logo`.

### motion.tsx

- Exposes: `Reveal` (scroll fade-up), `Spotlight` (pointer-follow card), `CountUp`, `useInView`.
- Careful: CSS lives in `src/index.css` (`.reveal`, `.spotlight`, keyframes). Under CSP `style-src 'self'` only CSSOM style changes work (React `style` props and `setProperty` are fine; never inline `<style>` or HTML `style=""`).

## Decisions

- 2026-12-13 No animation library: CSS transitions plus IntersectionObserver keep the bundle small; every effect honours `prefers-reduced-motion`.
