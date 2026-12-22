import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const { API_PROXY_TARGET } = loadEnv(mode, ".", "API_PROXY_TARGET");
  const proxy = {
    "/api": {
      target: API_PROXY_TARGET || "http://127.0.0.1:3001",
      changeOrigin: false,
      headers: { origin: "http://127.0.0.1:5173" },
    },
    "/health": {
      target: API_PROXY_TARGET || "http://127.0.0.1:3001",
      changeOrigin: false,
    },
  };

  return {
    plugins: [react()],
    server: { host: "127.0.0.1", proxy },
    build: {
      cssCodeSplit: true,
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes("node_modules/react") ||
                id.includes("node_modules/react-dom") ||
                id.includes("node_modules/react-router")) {
              return "react-vendor";
            }
            if (id.includes("node_modules/pdfjs-dist")) return "pdf";
            if (id.includes("node_modules/mammoth")) return "docx";
            if (id.includes("node_modules/lucide-react")) return "icons";
          },
        },
      },
    },
  };
});
