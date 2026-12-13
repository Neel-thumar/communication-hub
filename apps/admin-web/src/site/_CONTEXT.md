# apps/admin-web/src/site
> Context note. Follows the Context Notes Protocol: read `AGENTS.md` in the project root before editing this file or the code it describes.

Purpose: The public marketing home page (`/`) and the shared site header/footer, also used by the docs.

## Files
### LandingPage.tsx
- Does: Hero with animated background and `LiveDemo`, stats, features, how-it-works with code tabs, AI-agents, security, docs links, CTA.
- Careful: Static copy; keep claims (limits, scopes) in line with the README and `src/docs/`. Links to the admin console go to `/overview`.

### LiveDemo.tsx
- Does: Decorative looping chat preview (`aria-hidden`); shows the full conversation at once under reduced motion.

### SiteShell.tsx
- Exposes: `SiteHeader` (sticky, blur on scroll, mobile menu), `SiteFooter`, `Logo`.

### motion.tsx
- Exposes: `Reveal` (scroll fade-up), `Spotlight` (pointer-follow card), `CountUp`, `useInView`.
- Careful: CSS lives in `src/index.css` (`.reveal`, `.spotlight`, keyframes). Under CSP `style-src 'self'` only CSSOM style changes work (React `style` props and `setProperty` are fine; never inline `<style>` or HTML `style=""`).

## Decisions
- 2026-12-13 No animation library: CSS transitions plus IntersectionObserver keep the bundle small; every effect honours `prefers-reduced-motion`.
