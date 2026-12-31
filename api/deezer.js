import { json, params, upstream } from "../server/http.js";

const image = (...values) => values.find(v => typeof v === "string" && v.startsWith("https://")) || "";
function artist(a) {
  if (!a?.id) return null;
  return { id: a.id, name: a.name || "", picture: image(a.picture_xl, a.picture_big, a.picture_medium), link: a.link || "" };
}
function album(a) {
  if (!a?.id) return null;
  return { id: a.id, title: a.title || "", cover: image(a.cover_xl, a.cover_big, a.cover_medium),
    artist: artist(a.artist), link: a.link || "", releaseDate: a.release_date || "" };
}
function track(t) {
  if (!t?.id) return null;
  return { id: t.id, title: t.title || "", duration: t.duration || 0,
    artist: artist(t.artist), album: album(t.album), link: t.link || "" };
}
const list = (value, map) => (Array.isArray(value) ? value : value?.data || []).map(map).filter(Boolean);
export default async function deezer(req, res) {
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return json(res, 405, { error: "Método não permitido." }); }
  const p = params(req), type = p.get("type") || "chart", id = p.get("id") || "";
  const q = (p.get("q") || "").replace(/\s+/g, " ").trim().slice(0, 160);
  const category = p.get("category") || "track";
  if (!["chart", "search", "album", "artist", "track"].includes(type)) return json(res, 400, { error: "Tipo inválido." });
  if (type === "search" && (!q || !["track", "album", "artist"].includes(category))) return json(res, 400, { error: "Pesquisa inválida." });
  if (["album", "artist", "track"].includes(type) && !/^\d{1,15}$/.test(id)) return json(res, 400, { error: "ID inválido." });
  const url = new URL("https://api.deezer.com/");
  if (type === "chart") url.pathname = "/chart";
  else if (type === "search") { url.pathname = `/search/${category}`; url.searchParams.set("q", q); url.searchParams.set("limit", "20"); }
  else url.pathname = `/${type}/${id}`;
  try {
    let result = await upstream(url);
    if (type === "search" && category === "track" && q.includes(" ") && (!result.data?.data || result.data.data.length === 0)) {
      const fallbackUrl = new URL("https://api.deezer.com/search");
      fallbackUrl.searchParams.set("q", q);
      fallbackUrl.searchParams.set("limit", "20");
      const fallbackResult = await upstream(fallbackUrl).catch(() => null);
      if (fallbackResult && fallbackResult.status < 400 && Array.isArray(fallbackResult.data?.data) && fallbackResult.data.data.length > 0) {
        result = fallbackResult;
      }
    }
    if (result.status === 404) return json(res, 404, { error: "Item não encontrado." });
    if (result.status >= 400 || !result.data || result.data.error) return json(res, 502, { error: "Catálogo Deezer indisponível." });
    const d = result.data;
    if (type === "chart") return json(res, 200, { tracks: list(d.tracks, track), albums: list(d.albums, album), artists: list(d.artists, artist) }, true);
    if (type === "search") {
      return json(res, 200, { tracks: category === "track" ? list(d, track) : [],
        albums: category === "album" ? list(d, album) : [], artists: category === "artist" ? list(d, artist) : [] }, true);
    }
    const item = type === "album" ? album(d) : type === "artist" ? artist(d) : track(d);
    if (!item) return json(res, 404, { error: "Item não encontrado." });
    let tracks = type === "album" ? list(d.tracks, track) : [];
    let albums = [];
    if (type === "artist") {
      const [top, releases] = await Promise.all([
        upstream(`https://api.deezer.com/artist/${id}/top?limit=20`).catch(() => null),
        upstream(`https://api.deezer.com/artist/${id}/albums?limit=20`).catch(() => null),
      ]);
      tracks = list(top?.data?.data, track); albums = list(releases?.data?.data, album);
    }
    // As URLs de prévia expiram, por isso o detalhe da faixa não é guardado em cache.
    return json(res, 200, { item, tracks, albums }, type !== "track");
  } catch {
    return json(res, 502, { error: "Não foi possível consultar o catálogo Deezer." });
  }
}
