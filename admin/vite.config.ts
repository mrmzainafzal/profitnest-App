import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Dev proxy: forwards /api to the ProfitNest backend so the admin app talks
// same-origin in development (session cookies work without CORS gymnastics).
const apiTarget = process.env.VITE_ADMIN_API_URL ?? "http://localhost:3000";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: apiTarget,
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});