import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // During development, forward /api calls to the Express server.
    proxy: { "/api": "http://localhost:4000" },
  },
  build: {
    // The PDF viewer (pdf.js) is a large chunk, but it's loaded lazily — only when a student opens a
    // PDF material — so it never slows the first load. Raise the warning limit past its size.
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        // Keep React in its own chunk so it stays cached across app deploys (only the app code, which
        // changes often, is re-downloaded). rolldown takes manualChunks as a function.
        manualChunks(id) {
          if (/node_modules[/\\](react|react-dom|scheduler)[/\\]/.test(id)) return "react";
        },
      },
    },
  },
});
