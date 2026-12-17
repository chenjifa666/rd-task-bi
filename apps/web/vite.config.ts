import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  plugins: [vue()],
  server: {
    // 默认只绑本机；要让同事访问用 VITE_HOST=0.0.0.0（见 package.json 的 dev:lan）
    host: process.env.VITE_HOST || "127.0.0.1",
    port: 5180,
    strictPort: true,
    allowedHosts: true,
    proxy: {
      "/api": { target: process.env.API_URL || "http://127.0.0.1:8788", changeOrigin: true },
    },
  },
});