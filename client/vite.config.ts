import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import path from "path"

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  optimizeDeps: {
    // Pre-bundle heavy deps upfront so Vite never discovers them mid-serve
    // (which causes 504 "Outdated Optimize Dep" → white screen).
    include: [
      "react",
      "react-dom",
      "react-router-dom",
      "react/jsx-runtime",
      "react/jsx-dev-runtime",
      "@supabase/supabase-js",
      "recharts",
      "leaflet",
      "react-leaflet",
      "date-fns",
      "@tanstack/react-table",
      "@dnd-kit/core",
      "@dnd-kit/sortable",
      "lucide-react",
      "sonner",
      "cmdk",
      "clsx",
      "class-variance-authority",
      "tailwind-merge",
    ],
  },
  server: {
    port: 3001,
    // Force full page reload (not HMR) when optimized deps change,
    // preventing stale 504 chunks from being served to the browser.
    hmr: {
      overlay: true,
    },
    proxy: {
      "/api": {
        target: "http://localhost:5001",
        changeOrigin: true,
      },
    },
  },
})

