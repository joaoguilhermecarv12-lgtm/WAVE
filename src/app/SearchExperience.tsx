import { useEffect, useMemo, useState } from "react";
import { Search, X, Music2, MicVocal, Play } from "lucide-react";
import { useLibrary } from "./LibraryProvider";
import { useUI } from "./UIProvider";
import { usePlayer } from "./PlayerProvider";
import { CommunityTracks } from "./CommunityTracks";
import { SurpriseButton } from "./SurpriseButton";
import { CatalogSearchResults } from "./CatalogUI";
import { MediaCard, SectionTitle, TrackList } from "./Media";
import { albumKey } from "./types";
import { normalizeSearch, searchScore } from "./searchMatching";
import { useLyricsSearch } from "../services/musicApi";
import { detailPath, go } from "./navigation";

export function SearchExperience() {
  const { library, ready, loadError } = useLibrary();
  const ui = useUI();
  const player = usePlayer();
  const [input, setInput] = useState(() => new URLSearchParams(location.search).get("q") || "");
  const [debounced, setDebounced] = useState(input.trim());
  useEffect(() => {
    const sync = () => {
      const next = new URLSearchParams(location.search).get("q") || "";
      setInput(next);
      setDebounced(next.trim());
    };
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  useEffect(() => {
    const trimmed = input.trim();
    if (!trimmed) { setDebounced(""); return; }
    const timer = window.setTimeout(() => setDebounced(trimmed), 280);
    return () => window.clearTimeout(timer);
  }, [input]);
  function change(value: string) {
    setInput(value);
    history.replaceState(history.state, "", value.trim() ? "/search?q=" + encodeURIComponent(value.trim()) : "/search");
  }
  const query = debounced;
  const results = useMemo(() => {
    if (!query) return { tracks: [], albums: [], artists: [], playlists: [], featuredArtist: null as (typeof library.tracks)[number] | null, artistTracks: [] as typeof library.tracks };
    const normQ = normalizeSearch(query);
    const matches = (...values: string[]) => Number.isFinite(searchScore(query, ...values));
    const albums = [...new Map(library.tracks.map(t => [albumKey(t), t])).values()];
    const artists = [...new Map(library.tracks.map(t => [t.artist, t])).values()];
    const rankedTracks = library.tracks
      .filter(t => matches(t.title, t.artist, t.album))
      .sort((a, b) => {
        const aExact = normalizeSearch(a.title) === normQ ? 0 : 1;
        const bExact = normalizeSearch(b.title) === normQ ? 0 : 1;
        if (aExact !== bExact) return aExact - bExact;
        return searchScore(query, a.title, a.artist, a.album) - searchScore(query, b.title, b.artist, b.album);
      });
    const matchedArtists = artists
      .filter(t => matches(t.artist))
      .sort((a, b) => searchScore(query, a.artist) - searchScore(query, b.artist));
    const featuredArtist = matchedArtists.length && searchScore(query, matchedArtists[0].artist) <= 1.6 ? matchedArtists[0] : null;
    const artistTracks = featuredArtist ? library.tracks.filter(t => t.artist === featuredArtist.artist).slice(0, 6) : [];
    return {
      tracks: rankedTracks,
      albums: albums.filter(t => matches(t.album, t.artist)),
      artists: matchedArtists,
      playlists: library.playlists.filter(p => matches(p.name, p.description)),
      featuredArtist,
      artistTracks,
    };
  }, [library, query]);
  const count = results.tracks.length + results.albums.length + results.artists.length + results.playlists.length;
  const hasExactLocal = results.tracks.some(t => normalizeSearch(t.title) === normalizeSearch(query));
  const lyricsSearch = useLyricsSearch(query, query.length >= 4 && !hasExactLocal);

  return <div className="page-content search-experience">
    <button className="aura-pill" onClick={ui.community}>+ Adicionar música</button>
    <div className="search-sticky"><div className="search-field-glass">
      <Search size={21} aria-hidden="true" />
      <input autoFocus onKeyDown={e => { if (e.key === "Escape") { change(""); e.currentTarget.blur(); } }} aria-label="Pesquisar na biblioteca e no catálogo" value={input} onChange={e => change(e.target.value)} placeholder="Músicas, artistas, álbuns, playlists ou trechos da letra" />
      {input && <button aria-label="Limpar pesquisa" onClick={() => change("")}><X size={17} /></button>}
    </div></div>
    {!input.trim() ? <div className="search-discovery">
      <div className="search-discovery-icon"><Music2 size={25} /></div>
      <h1>Descubra sua biblioteca</h1>
      <p>Encontre uma música, artista ou trecho da letra — ou deixe sua coleção surpreender você.</p>
      <SurpriseButton />
    </div> : <>
      <div className="search-results-heading"><span className="eyebrow">Pesquisa</span><h1>Resultados para “{input.trim()}”</h1>
        {input.trim() !== debounced && <span className="search-status" role="status">Buscando…</span>}
      </div>
      {loadError ? <p className="search-status">Biblioteca indisponível. {loadError}</p> : !ready ? <p className="search-status">Carregando biblioteca…</p> : query ? <>
        {results.featuredArtist && (
          <section className="featured-artist-glass liquid-glass">
            <button className="featured-artist-main" onClick={() => go(detailPath("artist", results.featuredArtist!.artist))}>
              <img src={results.featuredArtist.cover} alt={results.featuredArtist.artist} />
              <span><small className="eyebrow">Artista em destaque</small><strong>{results.featuredArtist.artist}</strong><small>{results.artistTracks.length} música(s) na biblioteca</small></span>
            </button>
            {results.artistTracks.length > 0 && (
              <div className="featured-artist-actions">
                <button className="wave-primary" onClick={() => player.play(results.artistTracks[0].id, results.artistTracks.map(t => t.id))}><Play size={15} fill="currentColor" /> Ouvir</button>
              </div>
            )}
          </section>
        )}
        {count === 0 && <p className="search-status">Nenhum resultado na biblioteca local. Consultando catálogo e letras…</p>}
        {results.tracks.length > 0 && <section><SectionTitle title="Músicas" /><TrackList tracks={results.tracks} /></section>}
        {results.albums.length > 0 && <section><SectionTitle title="Álbuns" /><div className="media-grid">{results.albums.map(t => <MediaCard key={albumKey(t)} cover={t.cover} title={t.album} subtitle={t.artist} onOpen={() => go(detailPath("album", albumKey(t)))} />)}</div></section>}
        {results.artists.length > 0 && <section><SectionTitle title="Artistas" /><div className="media-grid">{results.artists.map(t => <MediaCard key={t.artist} cover={t.cover} title={t.artist} subtitle="Artista" round onOpen={() => go(detailPath("artist", t.artist))} />)}</div></section>}
        {results.playlists.length > 0 && <section><SectionTitle title="Playlists" /><div className="media-grid">{results.playlists.map(p => <MediaCard key={p.id} cover={p.cover} title={p.name} subtitle={`${p.trackIds.length} músicas`} onOpen={() => go(detailPath("playlist", p.id))} />)}</div></section>}
      </> : null}
      {query && <CommunityTracks query={query} />}
      {query && <CatalogSearchResults query={query} />}
      {query && lyricsSearch.state === "loading" && <section><SectionTitle title="Busca por letra" /><p className="search-status" role="status">Procurando trechos de letras…</p></section>}
      {query && lyricsSearch.state === "ready" && lyricsSearch.data.length > 0 && (
        <section>
          <SectionTitle eyebrow="LRCLIB · Letras" title="Encontradas pela letra" />
          <div className="lyrics-search-list">
            {lyricsSearch.data.map((hit, idx) => (
              <button key={`${hit.id ?? hit.trackName}-${idx}`} className="lyrics-search-hit" onClick={() => change(`${hit.trackName} ${hit.artistName}`)}>
                <span className="lyrics-hit-icon"><MicVocal size={16} /></span>
                <span>
                  <strong>{hit.trackName}</strong>
                  <small>{hit.artistName}{hit.albumName ? ` · ${hit.albumName}` : ""}</small>
                  {hit.snippet && <em>“{hit.snippet}”</em>}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </>}
  </div>;
}
