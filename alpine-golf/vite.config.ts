import { defineConfig } from "vite";

// base "./" makes the build work from any sub-path (GitHub Pages, Netlify, Vercel).
export default defineConfig({
  base: "./",
  build: { target: "es2022", chunkSizeWarningLimit: 900 },
});
