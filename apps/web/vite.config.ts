import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import vue from "@vitejs/plugin-vue";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

export default defineConfig(({ mode }) => {
  const rootEnv = loadEnv(mode, rootDir, "");
  const apiTarget = process.env.API_URL || rootEnv.API_URL || "http://127.0.0.1:8789";

  return {
    plugins: [vue()],
    server: {
      // 默认只绑本机；要让同事访问用 VITE_HOST=0.0.0.0（见 package.json 的 dev:lan）
      host: process.env.VITE_HOST || "127.0.0.1",
      port: 5180,
      strictPort: true,
      allowedHosts: true,
      proxy: {
        "/api": { target: apiTarget, changeOrigin: true },
        "/mcp": { target: apiTarget, changeOrigin: true },
      },
    },
  };
});