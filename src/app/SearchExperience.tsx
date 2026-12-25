import { useEffect, useMemo, useRef, useState } from "react";
import { Search, Shuffle, X, Music2 } from "lucide-react";
import { useLibrary } from "./LibraryProvider";
import { usePlayer } from "./PlayerProvider";
import { CatalogSearchResults } from "./CatalogUI";
import { MediaCard, SectionTitle, TrackList } from "./Media";
import { albumKey } from "./types";
import { detailPath, go } from "./navigation";

export function SearchExperience() {
  const { library, ready, loadError } = useLibrary();
  const player = usePlayer();
  const [input, setInput] = useState(() => new URLSearchParams(location.search).get("q") || "");
  const [query, setQuery] = useState(input.trim());
  const [notice, setNotice] = useState("");
  const last = useRef("");
  useEffect(() => {
    const sync = () => setInput(new URLSearchParams(location.search).get("q") || "");
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  useEffect(() => { const timer = setTimeout(() => setQuery(input.trim()), 350); return () => clearTimeout(timer); }, [input]);
  const results = useMemo(() => {
    const q = query.toLocaleLowerCase();
    const matches = (...values: string[]) => values.join(" ").toLocaleLowerCase().includes(q);
    const albums = [...new Map(library.tracks.map(t => [albumKey(t), t])).values()];
    const artists = [...new Map(library.tracks.map(t => [t.artist, t])).values()];
    return {
      tracks: library.tracks.filter(t => matches(t.title, t.artist, t.album)),
      albums: albums.filter(t => matches(t.album, t.artist)),
      artists: artists.filter(t => matches(t.artist)),
      playlists: library.playlists.filter(p => matches(p.name, p.description)),
    };
  }, [library, query]);
  function surprise() {
    const all = library.tracks;
    if (!all.length) { setNotice("Sua biblioteca ainda está vazia. Importe músicas para descobrir uma seleção surpresa."); return; }
    let choices = all.filter(t => t.id !== player.current?.id && t.id !== last.current);
    if (!choices.length) choices = all.filter(t => t.id !== player.current?.id);
    if (!choices.length) choices = all;
    const picked = choices[Math.floor(Math.random() * choices.length)];
    last.current = picked.id; setNotice(`Selecionada: ${picked.title} · ${picked.artist}`);
    player.play(picked.id, all.map(t => t.id));
  }
  const count = Object.values(results).reduce((sum, list) => sum + list.length, 0);
  const pending = input.trim() !== query;
  return <div className="page-content search-experience">
    <div className="search-sticky"><div className="search-field-glass">
      <Search size={21} aria-hidden="true" />
      <input aria-label="Pesquisar na biblioteca e no catálogo" value={input} onChange={e => setInput(e.target.value)} placeholder="Músicas, artistas, álbuns ou playlists" />
      {input && <button aria-label="Limpar pesquisa" onClick={() => setInput("")}><X size={17} /></button>}
    </div></div>
    {!input.trim() ? <div className="search-discovery">
      <div className="search-discovery-icon"><Music2 size={25} /></div>
      <h1>Descubra sua biblioteca</h1>
      <p>Encontre uma música ou deixe a sua coleção surpreender você.</p>
      <button className="surprise-glass" onClick={surprise}><Shuffle size={17} /> SURPREENDA-ME</button>
      <div className="surprise-notice" role="status">{notice}</div>
    </div> : pending ? <p className="search-status" role="status">Pesquisando…</p> : <>
      <div className="search-results-heading"><span className="eyebrow">Pesquisa</span><h1>Resultados para “{query}”</h1></div>
      {loadError ? <p className="search-status">Biblioteca indisponível. {loadError}</p> : !ready ? <p className="search-status">Carregando biblioteca…</p> : <>
        {count === 0 && <p className="search-status">Nenhum resultado na biblioteca local. Confira a grafia ou tente outro termo.</p>}
        {results.tracks.length > 0 && <section><SectionTitle title="Músicas" /><TrackList tracks={results.tracks} /></section>}
        {results.albums.length > 0 && <section><SectionTitle title="Álbuns" /><div className="media-grid">{results.albums.map(t => <MediaCard key={albumKey(t)} cover={t.cover} title={t.album} subtitle={t.artist} onOpen={() => go(detailPath("album", albumKey(t)))} />)}</div></section>}
        {results.artists.length > 0 && <section><SectionTitle title="Artistas" /><div className="media-grid">{results.artists.map(t => <MediaCard key={t.artist} cover={t.cover} title={t.artist} subtitle="Artista" round onOpen={() => go(detailPath("artist", t.artist))} />)}</div></section>}
        {results.playlists.length > 0 && <section><SectionTitle title="Playlists" /><div className="media-grid">{results.playlists.map(p => <MediaCard key={p.id} cover={p.cover} title={p.name} subtitle={`${p.trackIds.length} músicas`} onOpen={() => go(detailPath("playlist", p.id))} />)}</div></section>}
      </>}
      <CatalogSearchResults query={query} />
    </>}
  </div>;
}
