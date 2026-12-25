import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import deezer from "./api/deezer.js";
import lyrics from "./api/lyrics.js";

function localApi(): Plugin {
  const middleware = (req: any, res: any, next: () => void) => {
    const pathname = (req.url || "").split("?")[0];
    const handler = pathname === "/api/deezer" ? deezer : pathname === "/api/lyrics" ? lyrics : null;
    if (!handler) { next(); return; }
    void handler(req, res).catch(() => {
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader("Content-Type", "application/json");
      }
      res.end(JSON.stringify({ error: "Serviço indisponível." }));
    });
  };
  return {
    name: "aura-local-api",
    configureServer(server) { server.middlewares.use(middleware); },
    configurePreviewServer(server) { server.middlewares.use(middleware); },
  };
}
export default defineConfig({
  plugins: [react(), localApi()],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
});
