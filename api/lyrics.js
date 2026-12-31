import { json, params } from "../server/http.js";

const headers = { "User-Agent": "WaveApp/1.0", "Lrclib-Client": "WaveApp/1.0" };
const cache = new Map(), pending = new Map();
let queue = Promise.resolve(), nextRequest = 0, blockedUntil = 0;
const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
function lyrics(row) {
  if (!row || typeof row !== "object") return null;
  const plainLyrics = typeof row.plainLyrics === "string" && row.plainLyrics.trim() ? row.plainLyrics : null;
  const syncedLyrics = typeof row.syncedLyrics === "string" && row.syncedLyrics.trim() ? row.syncedLyrics : null;
  return plainLyrics || syncedLyrics ? { plainLyrics, syncedLyrics } : null;
}
function extractSnippet(text, query) {
  const clean = String(text || "").replace(/\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/g, "");
  const q = norm(query);
  const lines = clean.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const hit = lines.find(l => norm(l).includes(q));
  return (hit || lines[0] || "").slice(0, 140);
}
function request(url) {
  const task = queue.then(async () => {
    const wait = Math.max(0, nextRequest - Date.now());
    if (wait) await new Promise(resolve => setTimeout(resolve, wait));
    if (blockedUntil > Date.now()) return { status: 429 };
    try {
      const response = await fetch(url, { headers: { Accept: "application/json", ...headers }, signal: AbortSignal.timeout(8000) });
      if (response.status === 429 || response.status === 503) {
        const retry = response.headers.get("retry-after");
        const seconds = retry && /^\d+$/.test(retry) ? Number(retry) : retry ? Math.ceil((Date.parse(retry) - Date.now()) / 1000) : 5;
        blockedUntil = Date.now() + Math.max(1, Math.min(3600, Number.isFinite(seconds) ? seconds : 5)) * 1000;
        return { status: 429 };
      }
      if (!response.ok) return { status: response.status };
      if (!response.headers.get("content-type")?.includes("json")) throw new Error("Invalid response");
      return { status: response.status, data: await response.json() };
    } finally { nextRequest = Date.now() + 250; }
  });
  queue = task.then(() => {}, () => {});
  return task;
}
async function lookup(title, artist, album, duration, cachedOnly) {
  const exact = new URL(`https://lrclib.net/api/${cachedOnly ? "get-cached" : "get"}`);
  exact.searchParams.set("track_name", title); exact.searchParams.set("artist_name", artist);
  if (album) exact.searchParams.set("album_name", album);
  if (duration) exact.searchParams.set("duration", String(duration));
  let result = await request(exact);
  if (result.status === 404 && !cachedOnly) {
    const search = new URL("https://lrclib.net/api/search");
    search.searchParams.set("track_name", title); search.searchParams.set("artist_name", artist);
    result = await request(search);
    if (result.status === 404) return null;
    if (result.status >= 400) return { error: result.status };
    if (!Array.isArray(result.data)) throw new Error("Invalid response");
    const matches = result.data.filter(r => r && norm(r.trackName) === norm(title) && norm(r.artistName) === norm(artist) &&
      (!duration || !r.duration || Math.abs(r.duration - duration) <= 2) && (!album || norm(r.albumName) === norm(album)));
    return lyrics(matches[0]);
  }
  if (result.status === 404) return null;
  if (result.status >= 400) return { error: result.status };
  const row = result.data;
  if (!row || typeof row !== "object" || typeof row.trackName !== "string" || typeof row.artistName !== "string") throw new Error("Invalid response");
  if (norm(row.trackName) !== norm(title) || norm(row.artistName) !== norm(artist) ||
    (duration && row.duration && Math.abs(row.duration - duration) > 2) || (album && norm(row.albumName) !== norm(album))) return null;
  return lyrics(row);
}
async function lookupLyricsOvh(title, artist) {
  try {
    const url = `https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`;
    const response = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(5000) });
    if (!response.ok) return null;
    const data = await response.json().catch(() => null);
    const text = typeof data?.lyrics === "string" ? data.lyrics.trim() : "";
    return text ? { plainLyrics: text, syncedLyrics: null } : null;
  } catch {
    return null;
  }
}
export default async function getLyrics(req, res) {
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return json(res, 405, { error: "Método não permitido." }); }
  const p = params(req);
  if (p.get("mode") === "search") {
    const q = (p.get("q") || "").trim().slice(0, 160);
    if (q.length < 3) return json(res, 400, { error: "Consulta muito curta." });
    const searchKey = `search:${norm(q)}`;
    const cached = cache.get(searchKey);
    if (cached && cached.expires > Date.now()) return json(res, 200, cached.value, true);
    try {
      const url = new URL("https://lrclib.net/api/search");
      url.searchParams.set("q", q);
      const result = await request(url);
      if (result.status === 429) { res.setHeader("Retry-After", String(Math.max(1, Math.ceil((blockedUntil - Date.now()) / 1000)))); return json(res, 429, { error: "Tente novamente mais tarde." }); }
      if (result.status === 404) return json(res, 200, [], true);
      if (result.status >= 400 || !Array.isArray(result.data)) return json(res, 502, { error: "LRCLIB indisponível." });
      const items = result.data
        .filter(r => r && typeof r.trackName === "string" && typeof r.artistName === "string")
        .slice(0, 10)
        .map(r => {
          const parsed = lyrics(r);
          if (!parsed) return null;
          return {
            id: r.id,
            trackName: r.trackName,
            artistName: r.artistName,
            albumName: typeof r.albumName === "string" ? r.albumName : "",
            duration: Number.isFinite(r.duration) ? Math.round(r.duration) : 0,
            snippet: extractSnippet(parsed.plainLyrics || parsed.syncedLyrics || "", q),
            hasSynced: Boolean(parsed.syncedLyrics),
          };
        })
        .filter(Boolean);
      if (cache.size >= 256) cache.delete(cache.keys().next().value);
      cache.set(searchKey, { value: items, expires: Date.now() + 600000 });
      return json(res, 200, items, true);
    } catch { return json(res, 502, { error: "Não foi possível pesquisar letras." }); }
  }
  const title = (p.get("title") || "").trim(), artist = (p.get("artist") || "").trim(), album = (p.get("album") || "").trim();
  const raw = p.get("duration"), duration = raw ? Number(raw) : 0;
  if (!title || !artist || [title, artist, album].some(s => s.length > 160) || !Number.isFinite(duration) || duration < 0 || duration > 3600 || (raw && duration < 1))
    return json(res, 400, { error: "Metadados inválidos." });
  const cachedOnly = p.get("cached") === "1", key = JSON.stringify([norm(title), norm(artist), norm(album), Math.round(duration), cachedOnly]);
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return json(res, 200, hit.value, true);
  try {
    let work = pending.get(key);
    if (!work) {
      work = lookup(title, artist, album, Math.round(duration), cachedOnly).then(async value => {
        // Fallback silencioso para Lyrics.ovh apenas quando LRCLIB retorna vazio (404 / null).
        const resolved = (value === null && !cachedOnly)
          ? await lookupLyricsOvh(title, artist)
          : value;
        if (!resolved?.error) {
          if (cache.size >= 256) cache.delete(cache.keys().next().value);
          cache.set(key, { value: resolved, expires: Date.now() + (resolved ? 3600000 : 300000) });
        }
        return resolved;
      }).finally(() => pending.delete(key));
      pending.set(key, work);
    }
    const value = await work;
    if (value?.error === 429) { res.setHeader("Retry-After", String(Math.max(1, Math.ceil((blockedUntil - Date.now()) / 1000)))); return json(res, 429, { error: "Tente novamente mais tarde." }); }
    if (value?.error) return json(res, 502, { error: "LRCLIB indisponível." });
    return json(res, 200, value, true);
  } catch { return json(res, 502, { error: "Não foi possível consultar as letras." }); }
}
