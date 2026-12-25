import { json, params, upstream } from "../server/http.js";

const headers = { "User-Agent": "WaveApp/1.0", "Lrclib-Client": "WaveApp/1.0" };
const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
function lyrics(row) {
  if (!row || (!row.plainLyrics && !row.syncedLyrics)) return null;
  return { plainLyrics: row.plainLyrics || null, syncedLyrics: row.syncedLyrics || null };
}
export default async function getLyrics(req, res) {
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return json(res, 405, { error: "Método não permitido." }); }
  const p = params(req);
  const title = (p.get("title") || "").trim().slice(0, 160);
  const artist = (p.get("artist") || "").trim().slice(0, 160);
  const album = (p.get("album") || "").trim().slice(0, 160);
  const rawDuration = Number(p.get("duration"));
  const duration = Number.isFinite(rawDuration) && rawDuration > 0 ? Math.round(rawDuration) : 0;
  if (!title || !artist) return json(res, 400, { error: "Título e artista são obrigatórios." });
  const exact = new URL("https://lrclib.net/api/get");
  exact.searchParams.set("track_name", title); exact.searchParams.set("artist_name", artist);
  if (album) exact.searchParams.set("album_name", album);
  if (duration) exact.searchParams.set("duration", String(duration));
  try {
    let result = await upstream(exact, headers);
    if (result.status === 404) {
      const search = new URL("https://lrclib.net/api/search");
      search.searchParams.set("q", `${title} ${artist}`);
      result = await upstream(search, headers);
      if (result.status === 404) return json(res, 200, null, true);
      if (result.status >= 400) return json(res, 502, { error: "LRCLIB indisponível." });
      const matches = Array.isArray(result.data) ? result.data.filter(r =>
        norm(r.trackName) === norm(title) && norm(r.artistName) === norm(artist) &&
        (!duration || !r.duration || Math.abs(r.duration - duration) <= 3)) : [];
      const match = matches.find(r => album && norm(r.albumName) === norm(album)) || matches[0];
      return json(res, 200, lyrics(match), true);
    }
    if (result.status >= 400) return json(res, 502, { error: "LRCLIB indisponível." });
    return json(res, 200, lyrics(result.data), true);
  } catch {
    return json(res, 502, { error: "Não foi possível consultar as letras." });
  }
}
