import { useEffect, useState } from "react";

export type CatalogArtist = { id: number; name: string; picture: string; link: string };
export type CatalogAlbum = { id: number; title: string; cover: string; artist: CatalogArtist | null; link: string; releaseDate: string };
export type CatalogTrack = { id: number; title: string; duration: number; artist: CatalogArtist | null; album: CatalogAlbum | null; link: string; preview?: string };
export type Catalog = { tracks: CatalogTrack[]; albums: CatalogAlbum[]; artists: CatalogArtist[] };
export type CatalogDetail = { item: CatalogTrack | CatalogAlbum | CatalogArtist; tracks: CatalogTrack[]; albums: CatalogAlbum[] };
export type Lyrics = { plainLyrics: string | null; syncedLyrics: string | null };
export type CatalogKind = "track" | "album" | "artist";
const empty: Catalog = { tracks: [], albums: [], artists: [] };

async function request<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { signal, headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error("O serviço está indisponível no momento.");
  return response.json() as Promise<T>;
}
const chartCache: { expires: number; value?: Catalog; pending?: Promise<Catalog> } = { expires: 0 };
export function getChart() {
  if (chartCache.value && Date.now() < chartCache.expires) return Promise.resolve(chartCache.value);
  if (!chartCache.pending) {
    chartCache.pending = request<Catalog>("/api/catalog?type=chart").then(value => {
      chartCache.value = value; chartCache.expires = Date.now() + 5 * 60 * 1000; return value;
    }).finally(() => { chartCache.pending = undefined; });
  }
  return chartCache.pending;
}
export function useChart() {
  const [data, setData] = useState<Catalog>(empty);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setState("loading");
    getChart().then(d => { if (active) { setData(d); setState("ready"); } })
      .catch(() => { if (active) setState("error"); });
    return () => { active = false; };
  }, [attempt]);
  return { data, state, retry: () => setAttempt(n => n + 1) };
}
export function useCatalogSearch(query: string) {
  const [data, setData] = useState<Catalog>(empty);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) { setData(empty); setState("idle"); return; }
    const controller = new AbortController();
    setState("loading"); setData(empty);
    const timer = window.setTimeout(() => {
      Promise.all((["track", "album", "artist"] as const).map(category =>
        request<Catalog>(`/api/catalog?type=search&category=${category}&q=${encodeURIComponent(q)}`, controller.signal)))
        .then(([t, a, r]) => { if (!controller.signal.aborted) { setData({ tracks: t.tracks, albums: a.albums, artists: r.artists }); setState("ready"); } })
        .catch(() => { if (!controller.signal.aborted) setState("error"); });
    }, 350);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query]);
  return { data, state };
}
export const getDetail = (kind: CatalogKind, id: string, signal?: AbortSignal) =>
  request<CatalogDetail>(`/api/catalog?type=${kind}&id=${encodeURIComponent(id)}`, signal);
export const getLyrics = (title: string, artist: string, album: string, duration: number, signal?: AbortSignal) => {
  const p = new URLSearchParams({ title, artist });
  if (album) p.set("album", album);
  if (duration > 0) p.set("duration", String(Math.round(duration)));
  return request<Lyrics | null>(`/api/lyrics?${p}`, signal);
};
export type LyricSearchHit = {
  id?: number;
  trackName: string;
  artistName: string;
  albumName: string;
  duration: number;
  snippet: string;
  hasSynced: boolean;
};
export function useLyricsSearch(query: string, enabled = true) {
  const [data, setData] = useState<LyricSearchHit[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  useEffect(() => {
    const q = query.trim();
    if (!enabled || q.length < 4) { setData([]); setState("idle"); return; }
    const controller = new AbortController();
    setState("loading"); setData([]);
    const timer = window.setTimeout(() => {
      request<LyricSearchHit[]>(`/api/lyrics?mode=search&q=${encodeURIComponent(q)}`, controller.signal)
        .then(items => { if (!controller.signal.aborted) { setData(Array.isArray(items) ? items : []); setState("ready"); } })
        .catch(() => { if (!controller.signal.aborted) setState("error"); });
    }, 420);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query, enabled]);
  return { data, state };
}
export type LrcLine = { at: number; text: string };
export function parseLrc(text: string): LrcLine[] {
  const lines: LrcLine[] = [];
  for (const line of text.split(/\r?\n/)) {
    const stamps = [...line.matchAll(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    const words = line.replace(/\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]/g, "").trim();
    for (const m of stamps) lines.push({ at: Number(m[1]) * 60 + Number(m[2]) + Number((m[3] || "").padEnd(3, "0")) / 1000, text: words });
  }
  return lines.sort((a, b) => a.at - b.at);
}
