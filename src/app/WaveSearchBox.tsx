import { useId, useMemo, useState, type KeyboardEvent } from "react";
import { Disc3, Music2, Search, UserRound } from "lucide-react";
import { useCatalogSearch } from "../services/musicApi";
import { searchScore } from "./searchMatching";
import { useLibrary } from "./LibraryProvider";
import { usePlayer } from "./PlayerProvider";
import { toExternalTrack } from "../services/externalAudio";
import { detailPath, go } from "./navigation";
import { albumKey } from "./types";

type Suggestion = { key: string; kind: "track" | "album" | "artist"; title: string; subtitle: string; cover: string; score: number; select: () => void };
let savedQuery = "";
export function WaveSearchBox() {
  const { library } = useLibrary();
  const player = usePlayer();
  const [value, setValue] = useState(savedQuery);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const id = useId();
  const { data, state } = useCatalogSearch(open ? value : "");
  const items = useMemo(() => {
    const q = value.trim();
    if (q.length < 2) return [];
    const list: Suggestion[] = [];
    const add = (item: Omit<Suggestion, "score">, ...fields: string[]) => {
      const score = searchScore(q, ...fields);
      if (Number.isFinite(score)) list.push({ ...item, score });
    };
    for (const t of library.tracks) add({ key: `local-${t.id}`, kind: "track", title: t.title, subtitle: t.artist, cover: t.cover,
      select: () => player.play(t.id, library.tracks.map(x => x.id)) }, t.title, t.artist, t.album);
    for (const t of new Map(library.tracks.map(t => [albumKey(t), t])).values()) add({ key: `album-${albumKey(t)}`, kind: "album", title: t.album, subtitle: t.artist, cover: t.cover,
      select: () => go(detailPath("album", albumKey(t))) }, t.album, t.artist);
    for (const t of new Map(library.tracks.map(t => [t.artist, t])).values()) add({ key: `artist-${t.artist}`, kind: "artist", title: t.artist, subtitle: "Artista", cover: t.cover,
      select: () => go(detailPath("artist", t.artist)) }, t.artist);
    for (const t of data.tracks) add({ key: `deezer-track-${t.id}`, kind: "track", title: t.title, subtitle: t.artist?.name || "Deezer", cover: t.album?.cover || "",
      select: () => player.playExternal(toExternalTrack(t)) }, t.title, t.artist?.name || "");
    for (const a of data.albums) add({ key: `deezer-album-${a.id}`, kind: "album", title: a.title, subtitle: a.artist?.name || "Deezer", cover: a.cover,
      select: () => go(`/catalog/album/${a.id}`) }, a.title, a.artist?.name || "");
    for (const a of data.artists) add({ key: `deezer-artist-${a.id}`, kind: "artist", title: a.name, subtitle: "Artista · Deezer", cover: a.picture,
      select: () => go(`/catalog/artist/${a.id}`) }, a.name);
    const seen = new Set<string>();
    return list.sort((a, b) => a.score - b.score).filter(x => {
      const key = `${x.kind}:${x.title.toLocaleLowerCase()}:${x.subtitle.toLocaleLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key); return true;
    }).slice(0, 9);
  }, [value, library.tracks, data, player.play]);
  function close() { setOpen(false); setActive(-1); }
  function select(index: number) { items[index]?.select(); close(); }
  function submit() { go(value.trim() ? "/search?q=" + encodeURIComponent(value.trim()) : "/search"); close(); }
  function keyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") { e.preventDefault(); close(); e.currentTarget.blur(); }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); setOpen(true);
      if (items.length) setActive(n => (n + (e.key === "ArrowDown" ? 1 : n < 0 ? 0 : -1) + items.length) % items.length);
    }
    if (e.key === "Enter" && active >= 0 && open) { e.preventDefault(); select(active); }
  }
  const visible = open && value.trim().length >= 2;
  return <form className="catalog-search" role="search" onSubmit={e => { e.preventDefault(); submit(); }}
    onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) close(); }}>
    <Search size={17} aria-hidden="true" />
    <input role="combobox" aria-label="Pesquisar músicas" aria-autocomplete="list" aria-expanded={visible} aria-controls={visible ? id : undefined}
      aria-activedescendant={visible && active >= 0 ? `${id}-${active}` : undefined} placeholder="Pesquisar" value={value}
      onFocus={() => setOpen(true)} onKeyDown={keyDown} onChange={e => { savedQuery = e.target.value; setValue(e.target.value); setOpen(true); setActive(-1); }} />
    {visible && <div className="search-suggestions" id={id} role="listbox" aria-label="Sugestões de pesquisa">
      {state === "loading" && <p role="status">Pesquisando…</p>}
      {state === "error" && <p role="status">Catálogo indisponível. A biblioteca local continua disponível.</p>}
      {!items.length && state === "ready" && <p role="status">Nenhum resultado encontrado.</p>}
      {(["track", "album", "artist"] as const).map(kind => {
        const group = items.map((item, index) => ({ item, index })).filter(x => x.item.kind === kind);
        return group.length > 0 && <div role="group" aria-label={kind === "track" ? "Músicas" : kind === "album" ? "Álbuns" : "Artistas"} key={kind}>
          <div className="suggestion-heading" aria-hidden="true">{kind === "track" ? "Músicas" : kind === "album" ? "Álbuns" : "Artistas"}</div>
          {group.map(({ item, index }) => <div role="option" id={`${id}-${index}`} aria-selected={active === index} key={item.key}
            className="suggestion-option" onMouseDown={e => e.preventDefault()} onMouseEnter={() => setActive(index)} onClick={() => select(index)}>
            {item.cover ? <img src={item.cover} alt="" /> : <span className="suggestion-cover">{kind === "track" ? <Music2 /> : kind === "album" ? <Disc3 /> : <UserRound />}</span>}
            <span><strong>{item.title}</strong><small>{item.subtitle}</small></span>
          </div>)}
        </div>;
      })}
      <button type="submit" className="suggestion-all">Ver todos os resultados</button>
    </div>}
  </form>;
}
