import { json } from "../server/http.js";

export default async function tracks(req, res) {
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return json(res, 405, { error: "Método não permitido." }); }
  const base = process.env.SUPABASE_URL, key = process.env.SUPABASE_ANON_KEY;
  if (!base || !key) return json(res, 503, { error: "Catálogo próprio não configurado." });
  try {
    const origin = new URL(base).origin;
    const rows = [];
    for (let offset = 0; ; offset += 500) {
      const url = new URL("/rest/v1/wave_tracks", origin);
      url.searchParams.set("select", "id,title,artist,album,duration,cover_url,audio_url,created_at");
      url.searchParams.set("order", "created_at.desc,id.desc");
      url.searchParams.set("limit", "500"); url.searchParams.set("offset", String(offset));
      const response = await fetch(url, { headers: { apikey: key, Accept: "application/json" }, signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error("Catálogo indisponível");
      const page = await response.json();
      if (!Array.isArray(page)) throw new Error("Resposta inválida");
      for (const row of page) {
        if (!row?.id || typeof row.title !== "string" || typeof row.artist !== "string" || typeof row.audio_url !== "string") continue;
        let audio;
        try { audio = new URL(row.audio_url); } catch { continue; }
        if (audio.origin !== origin || !audio.pathname.startsWith("/storage/v1/object/public/wave-audio/")) continue;
        rows.push({ id: row.id, title: row.title, artist: row.artist, album: row.album || "", duration: Number(row.duration) || 0,
          cover_url: row.cover_url || "", audio_url: audio.href, created_at: row.created_at });
      }
      if (page.length < 500) break;
    }
    return json(res, 200, rows);
  } catch { return json(res, 502, { error: "Catálogo próprio indisponível." }); }
}
