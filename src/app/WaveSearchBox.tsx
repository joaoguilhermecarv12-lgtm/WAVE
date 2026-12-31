import { useEffect, useId, useMemo, useState, type KeyboardEvent } from "react";
import { Disc3, Music2, Search, UserRound } from "lucide-react";
import { useCatalogSearch } from "../services/musicApi";
import { normalizeSearch, searchScore } from "./searchMatching";
import { useLibrary } from "./LibraryProvider";
import { usePlayer } from "./PlayerProvider";
import { toExternalTrack } from "../services/externalAudio";
import { searchYouTubeTracks, type YouTubeCandidate } from "../services/youtubePlayer";
import { TrackMenuButton } from "./TrackMenuButton";
import { detailPath, go } from "./navigation";
import { albumKey, type Track } from "./types";
import { useAuth } from "@/auth/AuthProvider";
import { scopedKey } from "@/lib/userScope";
import { recordTasteSignal } from "@/lib/tasteProfile";

type Suggestion = { key: string; kind: "track" | "album" | "artist"; title: string; subtitle: string; cover: string; score: number; select: () => void; track?: Track; isLocal?: boolean };
const MAX_SEARCH_HISTORY = 15;

function readSearchHistory(userId?: string): Track[] {
  try {
    const raw = localStorage.getItem(scopedKey(userId, "search_history"));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, MAX_SEARCH_HISTORY) : [];
  } catch { return []; }
}

function writeSearchHistory(userId: string | undefined, list: Track[]) {
  try {
    localStorage.setItem(scopedKey(userId, "search_history"), JSON.stringify(list.slice(0, MAX_SEARCH_HISTORY)));
  } catch { /* armazenamento indisponível */ }
}

function pushSearchHistory(userId: string | undefined, track: Track): Track[] {
  const next = [track, ...readSearchHistory(userId).filter(t => t.id !== track.id)].slice(0, MAX_SEARCH_HISTORY);
  writeSearchHistory(userId, next);
  return next;
}

let savedQuery = "";
export function WaveSearchBox() {
  const { library } = useLibrary();
  const { user } = useAuth();
  const userId = user?.id;
  const player = usePlayer();
  const [value, setValue] = useState(savedQuery);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [history, setHistory] = useState<Track[]>(() => readSearchHistory(userId));
  useEffect(() => { setHistory(readSearchHistory(userId)); }, [userId]);
  const [ytItems, setYtItems] = useState<YouTubeCandidate[]>([]);
  const [ytState, setYtState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const id = useId();
  const { data, state } = useCatalogSearch(open ? value : "");
  const localAndDeezerCount = useMemo(() => {
    const q = value.trim();
    if (q.length < 2) return 0;
    const localHits = library.tracks.filter(t => Number.isFinite(searchScore(q, t.title, t.artist, t.album))).length;
    const deezerHits = data.tracks.filter(t => Number.isFinite(searchScore(q, t.title, t.artist?.name || ""))).length;
    return localHits + deezerHits;
  }, [value, library.tracks, data.tracks]);

  useEffect(() => {
    const q = value.replace(/\s+/g, " ").trim();
    if (!open || q.length < 2 || state === "loading" || (state === "ready" && localAndDeezerCount >= 2)) {
      if (q.length < 2) { setYtItems([]); setYtState("idle"); }
      return;
    }
    const controller = new AbortController();
    setYtState("loading");
    const timer = window.setTimeout(() => {
      searchYouTubeTracks(q, controller.signal)
        .then(res => {
          if (controller.signal.aborted) return;
          setYtItems(res.items || []);
          setYtState("ready");
        })
        .catch(() => {
          if (!controller.signal.aborted) { setYtItems([]); setYtState("error"); }
        });
    }, 300);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [open, value, state, localAndDeezerCount]);

  const items = useMemo(() => {
    const q = value.replace(/\s+/g, " ").trim();
    if (q.length < 2) return [];
    const list: Suggestion[] = [];
    const add = (item: Omit<Suggestion, "score">, ...fields: string[]) => {
      const score = searchScore(q, ...fields);
      if (Number.isFinite(score)) list.push({ ...item, score });
    };
    for (const t of library.tracks) add({ key: `local-${t.id}`, kind: "track", title: t.title, subtitle: t.artist, cover: t.cover, track: t, isLocal: true,
      select: () => player.play(t.id, library.tracks.map(x => x.id)) }, t.title, t.artist, t.album);
    for (const t of new Map(library.tracks.map(t => [albumKey(t), t])).values()) add({ key: `album-${albumKey(t)}`, kind: "album", title: t.album, subtitle: t.artist, cover: t.cover,
      select: () => go(detailPath("album", albumKey(t))) }, t.album, t.artist);
    for (const t of new Map(library.tracks.map(t => [t.artist, t])).values()) add({ key: `artist-${t.artist}`, kind: "artist", title: t.artist, subtitle: "Artista", cover: t.cover,
      select: () => go(detailPath("artist", t.artist)) }, t.artist);
    for (const t of data.tracks) {
      const ext = toExternalTrack(t);
      add({ key: `deezer-track-${t.id}`, kind: "track", title: t.title, subtitle: t.artist?.name || "Deezer", cover: t.album?.cover || "", track: ext,
        select: () => player.playExternal(ext) }, t.title, t.artist?.name || "");
    }
    for (const a of data.albums) add({ key: `deezer-album-${a.id}`, kind: "album", title: a.title, subtitle: a.artist?.name || "Deezer", cover: a.cover,
      select: () => go(`/catalog/album/${a.id}`) }, a.title, a.artist?.name || "");
    for (const a of data.artists) add({ key: `deezer-artist-${a.id}`, kind: "artist", title: a.name, subtitle: "Artista · Deezer", cover: a.picture,
      select: () => go(`/catalog/artist/${a.id}`) }, a.name);
    for (const yt of ytItems) {
      const ytTrack: Track = {
        id: `youtube:${yt.videoId}`,
        title: yt.title,
        artist: yt.channelTitle || "YouTube",
        album: "YouTube",
        duration: 0,
        cover: yt.thumbnail || `https://i.ytimg.com/vi/${yt.videoId}/mqdefault.jpg`,
        addedAt: Date.now(),
        youtubeId: yt.videoId,
        sourceType: "youtube",
      };
      add({
        key: `yt-track-${yt.videoId}`,
        kind: "track",
        title: yt.title,
        subtitle: `${yt.channelTitle || "YouTube"} · YouTube`,
        cover: ytTrack.cover,
        track: ytTrack,
        select: () => player.playExternal(ytTrack),
      }, yt.title, yt.channelTitle || "");
    }
    const seen = new Set<string>();
    return list.sort((a, b) => a.score - b.score).filter(x => {
      const cleanTitle = normalizeSearch(x.title).replace(/\s*\(.*?\)\s*/g, " ").trim();
      const key = `${x.kind}:${cleanTitle}`;
      if (seen.has(key)) return false;
      seen.add(key); return true;
    }).slice(0, 9);
  }, [value, library.tracks, data, ytItems, player.play, player.playExternal]);
  function close() { setOpen(false); setActive(-1); }
  function select(index: number) {
    const item = items[index];
    if (item?.track) {
      setHistory(pushSearchHistory(userId, item.track));
      recordTasteSignal(userId, "search", { artist: item.track.artist, query: value });
    }
    item?.select();
    close();
  }
  function removeHistoryItem(trackId: string) {
    const next = readSearchHistory(userId).filter(t => t.id !== trackId);
    writeSearchHistory(userId, next);
    setHistory(next);
  }
  function clearHistory() {
    writeSearchHistory(userId, []);
    setHistory([]);
  }
  function submit() {
    if (value.trim()) recordTasteSignal(userId, "search", { query: value.trim() });
    go(value.trim() ? "/search?q=" + encodeURIComponent(value.trim()) : "/search");
    close();
  }
  function keyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") { e.preventDefault(); close(); e.currentTarget.blur(); }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); setOpen(true);
      if (items.length) setActive(n => (n + (e.key === "ArrowDown" ? 1 : n < 0 ? 0 : -1) + items.length) % items.length);
    }
    if (e.key === "Enter" && active >= 0 && open) { e.preventDefault(); select(active); }
  }
  const showResults = open && value.trim().length >= 2;
  const showHistory = open && value.trim().length < 2 && history.length > 0;
  const visible = showResults || showHistory;
  const isSearching = state === "loading" || ytState === "loading";
  return <form className="catalog-search" role="search" onSubmit={e => { e.preventDefault(); submit(); }}
    onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) close(); }}>
    <Search size={17} aria-hidden="true" />
    <input role="combobox" aria-label="Pesquisar músicas" aria-autocomplete="list" aria-expanded={visible} aria-controls={visible ? id : undefined}
      aria-activedescendant={showResults && active >= 0 ? `${id}-${active}` : undefined} placeholder="Pesquisar" value={value}
      onFocus={() => { setHistory(readSearchHistory(userId)); setOpen(true); }} onKeyDown={keyDown} onChange={e => { savedQuery = e.target.value; setValue(e.target.value); setOpen(true); setActive(-1); }} />
    {showHistory && <div className="search-suggestions" id={id} role="listbox" aria-label="Histórico de pesquisa">
      <div className="suggestion-heading" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span>Pesquisadas recentemente</span>
        <button type="button" onMouseDown={e => e.preventDefault()} onClick={clearHistory} style={{ fontSize: 11, color: "var(--muted)", textDecoration: "underline" }}>Limpar histórico</button>
      </div>
      {history.map(t => (
        <div role="option" key={`hist-${t.id}`} className="suggestion-option" onMouseDown={e => e.preventDefault()}
          onClick={() => { setHistory(pushSearchHistory(userId, t)); player.playExternal(t); close(); }}>
          {t.cover ? <img src={t.cover} alt="" /> : <span className="suggestion-cover"><Music2 /></span>}
          <span><strong>{t.title}</strong><small>{t.artist}</small></span>
          <TrackMenuButton track={t} className="suggestion-menu-btn" onRemoveHistory={() => removeHistoryItem(t.id)} />
        </div>
      ))}
    </div>}
    {showResults && <div className="search-suggestions" id={id} role="listbox" aria-label="Sugestões de pesquisa">
      {isSearching && <p role="status">Buscando…</p>}
      {state === "error" && !items.length && !isSearching && <p role="status">Catálogo indisponível. A biblioteca local continua disponível.</p>}
      {!items.length && !isSearching && state !== "idle" && <p role="status">Nenhum resultado encontrado.</p>}
      {(["track", "album", "artist"] as const).map(kind => {
        const group = items.map((item, index) => ({ item, index })).filter(x => x.item.kind === kind);
        return group.length > 0 && <div role="group" aria-label={kind === "track" ? "Músicas" : kind === "album" ? "Álbuns" : "Artistas"} key={kind}>
          <div className="suggestion-heading" aria-hidden="true">{kind === "track" ? "Músicas" : kind === "album" ? "Álbuns" : "Artistas"}</div>
          {group.map(({ item, index }) => <div role="option" id={`${id}-${index}`} aria-selected={active === index} key={item.key}
            className="suggestion-option" onMouseDown={e => e.preventDefault()} onMouseEnter={() => setActive(index)} onClick={() => select(index)}>
            {item.cover ? <img src={item.cover} alt="" /> : <span className="suggestion-cover">{kind === "track" ? <Music2 /> : kind === "album" ? <Disc3 /> : <UserRound />}</span>}
            <span><strong>{item.title}</strong><small>{item.subtitle}</small></span>
            {item.track && <TrackMenuButton track={item.track} isLocal={item.isLocal} className="suggestion-menu-btn" />}
          </div>)}
        </div>;
      })}
      <button type="submit" className="suggestion-all">Ver todos os resultados</button>
    </div>}
  </form>;
}
