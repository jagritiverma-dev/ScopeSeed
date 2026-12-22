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
    optimizeDeps: { entries: ["index.html"] },
    server: {
      host: "127.0.0.1",
      proxy,
      watch: { ignored: ["**/tmp/hero-browser/**"] },
    },
  };
});
