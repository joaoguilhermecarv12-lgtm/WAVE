import { json } from "../server/http.js";
import { readBody, youtubeId } from "../server/body.js";
import { requireUser } from "../server/require-user.js";

const columns = "id,title,artist,album,duration,cover_url,source_type,youtube_id,audio_url,posted_by,created_at";
export default async function tracks(req, res) {
  if (!["GET", "POST"].includes(req.method)) { res.setHeader("Allow", "GET, POST"); return json(res, 405, { error: "Método não permitido." }); }
  const base = process.env.SUPABASE_URL, key = process.env.SUPABASE_ANON_KEY;
  if (!base || !key) return json(res, 503, { error: "Catálogo próprio não configurado." });
  try {
    const origin = new URL(base).origin, url = new URL("/rest/v1/wave_tracks", origin);
    const headers = { apikey: key, Accept: "application/json" };
    if (req.method === "POST") {
      const user = await requireUser(req, res, origin, key);
      if (!user) return;
      let body;
      try { body = JSON.parse((await readBody(req, 8192)).toString()); } catch { return json(res, 400, { error: "Dados inválidos." }); }
      const title = String(body.title || "").trim().slice(0, 160), artist = String(body.artist || "").trim().slice(0, 160);
      const kind = body.source_type, id = kind === "youtube" ? youtubeId(body.youtube_id || body.youtube_url) : null;
      let audio = null;
      if (kind === "upload") {
        try { const u = new URL(body.audio_url); if (u.origin === origin && u.pathname.startsWith("/storage/v1/object/public/wave-audio/")) audio = u.href; } catch {}
      }
      if (!title || !artist || !["youtube", "upload"].includes(kind) || (kind === "youtube" && !id) || (kind === "upload" && !audio))
        return json(res, 400, { error: "Informe título, artista e uma origem válida." });
      const duration = Number(body.duration);
      const row = { title, artist, album: String(body.album || "").slice(0, 160), duration: Number.isFinite(duration) && duration > 0 ? Math.round(duration) : null,
        source_type: kind, youtube_id: id, audio_url: audio, cover_url: id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : "",
        posted_by: String(body.posted_by || "Anônimo").trim().slice(0, 80) || "Anônimo" };
      url.searchParams.set("select", columns);
      const response = await fetch(url, { method: "POST", headers: { ...headers, Authorization: `Bearer ${user.token}`, "Content-Type": "application/json", Prefer: "return=representation" }, body: JSON.stringify(row), signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error("Publicação indisponível");
      return json(res, 201, (await response.json())[0]);
    }
    url.searchParams.set("select", columns); url.searchParams.set("order", "created_at.desc,id.desc");
    const rows = [];
    for (let offset = 0; ; offset += 500) {
      url.searchParams.set("limit", "500"); url.searchParams.set("offset", String(offset));
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw new Error("Catálogo indisponível");
      const page = await response.json();
      if (!Array.isArray(page)) throw new Error("Resposta inválida");
      rows.push(...page);
      if (page.length < 500) break;
    }
    return json(res, 200, rows);
  } catch { return json(res, 502, { error: "Catálogo próprio indisponível." }); }
}
