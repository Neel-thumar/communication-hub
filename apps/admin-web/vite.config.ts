import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vitest/config";

// The browser only ever talks to its own origin; Vite forwards /api to the
// hub API, so the session cookie (SameSite=Strict, Path=/api/v1) just works
// and no CORS is needed.
const apiTarget = process.env.HUB_API_URL ?? "http://127.0.0.1:3000";
// Agent pages (links, sessions, start) are served by the API as markdown.
// The hidden agent brief in "/" is injected by the API in production only.
const proxy = {
  "/api": { target: apiTarget },
  "/agent-connect/c/": { target: apiTarget },
  "/agent-connect/s/": { target: apiTarget },
  "/agent-connect/start": { target: apiTarget },
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { host: "127.0.0.1", port: 5173, proxy },
  preview: { host: "127.0.0.1", port: 4173, proxy },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    css: false,
    // The idea pages are tested with thousands of random clicks; a busy or slow
    // machine needs more than the usual 5 s for that.
    testTimeout: 30_000,
  },
});
