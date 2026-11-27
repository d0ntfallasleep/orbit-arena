import { defineConfig } from "vite";
const target = `http://127.0.0.1:${process.env.PORT ?? 3000}`;
export default defineConfig({
  server: {
    host: "127.0.0.1",
    proxy: { "/api": target, "/health": target, "/ws": { target, ws: true } },
  },
});
