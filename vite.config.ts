import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import deezer from "./api/deezer.js";
import lyrics from "./api/lyrics.js";
import tracks from "./api/tracks.js";
import upload from "./api/upload.js";
import externalAudio from "./api/external-audio.js";

function localApi(): Plugin {
  const middleware = (req: any, res: any, next: () => void) => {
    const pathname = (req.url || "").split("?")[0];
    const handler = pathname === "/api/deezer" || pathname === "/api/catalog" ? deezer : pathname === "/api/lyrics" ? lyrics : pathname === "/api/tracks" ? tracks : pathname === "/api/upload" ? upload : pathname === "/api/external-audio" ? externalAudio : null;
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
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  for (const key of ["SUPABASE_URL", "SUPABASE_ANON_KEY", "EXTERNAL_AUDIO_API_URL"]) if (!process.env[key] && env[key]) process.env[key] = env[key];
  return {
  plugins: [react(), localApi()],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  };
});
