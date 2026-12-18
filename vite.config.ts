import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss(), cloudflare()],
  build: { target: "es2022" },
  // One React instance for the whole app, including the lazily loaded admin chunks.
  // Without this a re-optimised dependency graph can hand a dynamic import its own
  // copy of React and every hook in the admin console throws "Invalid hook call".
  resolve: {
    dedupe: ["react", "react-dom", "react-router-dom"],
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: {
    // Wrangler rewrites its local dev registry inside .cache/xdg every few seconds.
    // Vite watches the project root, so without these ignores the page would
    // full-reload on every rewrite (the "reloads every 10 seconds" bug).
    watch: {
      ignored: [
        "**/.cache/**",
        "**/.wrangler/**",
        "**/.npm-cache/**",
        "**/node_modules/**",
        "**/dist/**",
        "**/docs/evidence/**",
      ],
    },
  },
});
