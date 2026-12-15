import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vitest/config";

// The browser only ever talks to its own origin; Vite forwards /api to the
// hub API, so the session cookie (SameSite=Strict, Path=/api/v1) just works
// and no CORS is needed.
const apiTarget = process.env.HUB_API_URL ?? "http://127.0.0.1:3000";
// Agent links (/agent-connect/c/<secret>) are served by the API as text.
const proxy = {
  "/api": { target: apiTarget },
  "/agent-connect/c/": { target: apiTarget },
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { host: "127.0.0.1", port: 5173, proxy },
  preview: { host: "127.0.0.1", port: 4173, proxy },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    css: false,
  },
});
