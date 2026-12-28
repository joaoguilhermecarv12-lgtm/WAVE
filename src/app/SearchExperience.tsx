import { useEffect, useMemo, useState } from "react";
import { Search, X, Music2 } from "lucide-react";
import { useLibrary } from "./LibraryProvider";
import { useUI } from "./UIProvider";
import { CommunityTracks } from "./CommunityTracks";
import { SurpriseButton } from "./SurpriseButton";
import { CatalogSearchResults } from "./CatalogUI";
import { MediaCard, SectionTitle, TrackList } from "./Media";
import { albumKey } from "./types";
import { searchScore } from "./searchMatching";
import { detailPath, go } from "./navigation";

export function SearchExperience() {
  const { library, ready, loadError } = useLibrary();
  const ui = useUI();
  const [input, setInput] = useState(() => new URLSearchParams(location.search).get("q") || "");
  useEffect(() => {
    const sync = () => setInput(new URLSearchParams(location.search).get("q") || "");
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  function change(value: string) {
    setInput(value);
    history.replaceState(history.state, "", value.trim() ? "/search?q=" + encodeURIComponent(value.trim()) : "/search");
  }
  const query = input.trim();
  const results = useMemo(() => {
    const matches = (...values: string[]) => Number.isFinite(searchScore(query, ...values));
    const albums = [...new Map(library.tracks.map(t => [albumKey(t), t])).values()];
    const artists = [...new Map(library.tracks.map(t => [t.artist, t])).values()];
    return {
      tracks: library.tracks.filter(t => matches(t.title, t.artist, t.album)).sort((a, b) => searchScore(query, a.title, a.artist, a.album) - searchScore(query, b.title, b.artist, b.album)),
      albums: albums.filter(t => matches(t.album, t.artist)),
      artists: artists.filter(t => matches(t.artist)),
      playlists: library.playlists.filter(p => matches(p.name, p.description)),
    };
  }, [library, query]);
  const count = Object.values(results).reduce((sum, list) => sum + list.length, 0);

  return <div className="page-content search-experience">
    <button className="aura-pill" onClick={ui.community}>+ Adicionar música</button>
    <div className="search-sticky"><div className="search-field-glass">
      <Search size={21} aria-hidden="true" />
      <input autoFocus onKeyDown={e => { if (e.key === "Escape") { change(""); e.currentTarget.blur(); } }} aria-label="Pesquisar na biblioteca e no catálogo" value={input} onChange={e => change(e.target.value)} placeholder="Músicas, artistas, álbuns ou playlists" />
      {input && <button aria-label="Limpar pesquisa" onClick={() => change("")}><X size={17} /></button>}
    </div></div>
    {!input.trim() ? <div className="search-discovery">
      <div className="search-discovery-icon"><Music2 size={25} /></div>
      <h1>Descubra sua biblioteca</h1>
      <p>Encontre uma música ou deixe a sua coleção surpreender você.</p>
      <SurpriseButton />
    </div> : <>
      <div className="search-results-heading"><span className="eyebrow">Pesquisa</span><h1>Resultados para “{query}”</h1></div>
      {loadError ? <p className="search-status">Biblioteca indisponível. {loadError}</p> : !ready ? <p className="search-status">Carregando biblioteca…</p> : <>
        {count === 0 && <p className="search-status">Nenhum resultado na biblioteca local. Confira a grafia ou tente outro termo.</p>}
        {results.tracks.length > 0 && <section><SectionTitle title="Músicas" /><TrackList tracks={results.tracks} /></section>}
        {results.albums.length > 0 && <section><SectionTitle title="Álbuns" /><div className="media-grid">{results.albums.map(t => <MediaCard key={albumKey(t)} cover={t.cover} title={t.album} subtitle={t.artist} onOpen={() => go(detailPath("album", albumKey(t)))} />)}</div></section>}
        {results.artists.length > 0 && <section><SectionTitle title="Artistas" /><div className="media-grid">{results.artists.map(t => <MediaCard key={t.artist} cover={t.cover} title={t.artist} subtitle="Artista" round onOpen={() => go(detailPath("artist", t.artist))} />)}</div></section>}
        {results.playlists.length > 0 && <section><SectionTitle title="Playlists" /><div className="media-grid">{results.playlists.map(p => <MediaCard key={p.id} cover={p.cover} title={p.name} subtitle={`${p.trackIds.length} músicas`} onOpen={() => go(detailPath("playlist", p.id))} />)}</div></section>}
      </>}
      <CommunityTracks query={query} />
      <CatalogSearchResults query={query} />
    </>}
  </div>;
}
