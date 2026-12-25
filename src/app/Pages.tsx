import { useEffect, useState } from "react";
import { ArrowRight, ListMusic, Music2, Play, Radio, Search } from "lucide-react";
import { useLibrary } from "./LibraryProvider";
import { usePlayer } from "./PlayerProvider";
import { useUI } from "./UIProvider";
import { Empty, MediaCard, SectionTitle, TrackList } from "./Media";
import { decodePart, detailPath, go } from "./navigation";
import { albumKey, art, genres, time, type Track } from "./types";

function unique<T>(items: T[], key: (t: T) => string) {
  return [...new Map(items.map(t => [key(t), t])).values()];
}
function useCollections() {
  const { library } = useLibrary();
  return {
    albums: unique(library.tracks, albumKey),
    artists: unique(library.tracks, t => t.artist),
    recent: library.history.flatMap(id => library.tracks.filter(t => t.id === id)),
  };
}
function Albums({ tracks }: { tracks: Track[] }) {
  return <div className="media-grid">{tracks.map(t => <MediaCard key={albumKey(t)} cover={t.cover} title={t.album} subtitle={t.artist} onOpen={() => go(detailPath("album", albumKey(t)))} />)}</div>;
}
function Artists({ tracks }: { tracks: Track[] }) {
  return <div className="media-grid">{tracks.map(t => <MediaCard key={t.artist} cover={t.cover} title={t.artist} subtitle="Artista" round onOpen={() => go(detailPath("artist", t.artist))} />)}</div>;
}
function Playlists({ ids }: { ids?: string[] }) {
  const { library } = useLibrary();
  return <div className="media-grid">{library.playlists.filter(p => !ids || ids.includes(p.id)).map(p => <MediaCard key={p.id} cover={p.cover} title={p.name} subtitle={`${p.trackIds.length} músicas`} onOpen={() => go(detailPath("playlist", p.id))} />)}</div>;
}
function Genres() {
  return <div className="media-grid genre-grid">{genres.map((g, i) => <MediaCard key={g} cover={art(i + 1)} title={g} subtitle="Explorar gênero" onOpen={() => go(detailPath("genre", g))} />)}</div>;
}
export function HomePage() {
  const { library } = useLibrary();
  const { albums, artists, recent } = useCollections();
  const ui = useUI();
  return <div className="page-content home-page">
    <div className="editorial-hero">
      <div className="hero-art" style={{ backgroundImage: `url(${art(6)})` }} />
      <div className="editorial-copy"><span className="eyebrow"><span className="live-dot" /> WAVE. EDITORIAL</span>
        <h1>O som em todas as suas formas.</h1>
        <p>Seu espaço para ouvir, descobrir e organizar música.</p>
        <div className="hero-buttons"><button className="wave-primary" onClick={() => go("/explore")}>Explorar Wave. <ArrowRight size={17} /></button>
          <button className="wave-secondary" onClick={ui.importFiles}><Music2 size={17} /> Importar músicas</button></div>
      </div>
    </div>
    {recent.length > 0 && <section><SectionTitle eyebrow="Sua atividade" title="Tocadas recentemente" action={<button className="section-link" onClick={() => go("/recent")}>Ver tudo <ArrowRight size={15} /></button>} /><TrackList tracks={recent.slice(0, 4)} /></section>}
    <section><SectionTitle eyebrow="Curadoria visual" title="Explore por gênero" action={<button className="section-link" onClick={() => go("/explore")}>Explorar <ArrowRight size={15} /></button>} /><Genres /></section>
    {albums.length > 0 ? <>
      <section><SectionTitle title="Álbuns na sua biblioteca" /><Albums tracks={albums.slice(0, 6)} /></section>
      <section><SectionTitle title="Artistas em destaque" /><Artists tracks={artists.slice(0, 6)} /></section>
    </> : <section><SectionTitle title="Sua biblioteca" /><Empty title="Sua coleção começa aqui" text="Importe arquivos de áudio que você tem autorização para ouvir. Eles ficam neste navegador." action="Importar músicas" onAction={ui.importFiles} /></section>}
    {library.playlists.length > 0 && <section><SectionTitle title="Suas playlists" /><Playlists /></section>}
  </div>;
}
export function ExplorePage() {
  const { library } = useLibrary();
  const { albums, artists } = useCollections();
  return <div className="page-content"><div className="page-intro"><span className="eyebrow">Descoberta</span><h1>Explorar</h1><p>Encontre gêneros e navegue pela sua coleção.</p></div>
    <section><SectionTitle title="Gêneros musicais" /><Genres /></section>
    {library.playlists.length > 0 && <section><SectionTitle title="Playlists" /><Playlists /></section>}
    {albums.length > 0 && <section><SectionTitle title="Álbuns" /><Albums tracks={albums} /></section>}
    {artists.length > 0 && <section><SectionTitle title="Artistas" /><Artists tracks={artists} /></section>}
    {library.tracks.length > 0 && <section><SectionTitle title="Adicionadas recentemente" /><TrackList tracks={library.tracks.slice(0, 12)} /></section>}
  </div>;
}
export function SearchPage() {
  const { library, ready, loadError } = useLibrary();
  const { albums, artists } = useCollections();
  const [input, setInput] = useState(() => new URLSearchParams(window.location.search).get("q") || "");
  const [query, setQuery] = useState(() => (new URLSearchParams(window.location.search).get("q") || "").trim().toLocaleLowerCase());
  useEffect(() => {
    const sync = () => setInput(new URLSearchParams(window.location.search).get("q") || "");
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  useEffect(() => { const timer = setTimeout(() => setQuery(input.trim().toLocaleLowerCase()), 180); return () => clearTimeout(timer); }, [input]);
  const matches = (...text: string[]) => text.join(" ").toLocaleLowerCase().includes(query);
  const tracks = library.tracks.filter(t => matches(t.title, t.artist, t.album));
  const foundAlbums = albums.filter(t => matches(t.album, t.artist));
  const foundArtists = artists.filter(t => matches(t.artist));
  const playlists = library.playlists.filter(p => matches(p.name, p.description));
  const count = tracks.length + foundAlbums.length + foundArtists.length + playlists.length;
  return <div className="page-content"><div className="page-intro"><span className="eyebrow">Sua coleção</span><h1>Pesquisar</h1></div>
    <label className="search-box"><Search size={21} /><input autoFocus value={input} onChange={e => setInput(e.target.value)} placeholder="Músicas, artistas, álbuns ou playlists" /></label>
    {loadError ? <Empty title="Biblioteca indisponível" text={loadError} /> : !ready ? <p className="muted">Carregando biblioteca…</p> : input.trim() !== query && input.trim().toLocaleLowerCase() !== query ? <p className="muted">Pesquisando…</p> :
      !query ? <Empty title="O que você quer ouvir?" text="Pesquise na sua biblioteca local." /> : !count ? <Empty title="Nenhum resultado" text="Tente outro nome ou importe músicas para a biblioteca." /> : <>
        {tracks.length > 0 && <section><SectionTitle title="Músicas" /><TrackList tracks={tracks} /></section>}
        {foundAlbums.length > 0 && <section><SectionTitle title="Álbuns" /><Albums tracks={foundAlbums} /></section>}
        {foundArtists.length > 0 && <section><SectionTitle title="Artistas" /><Artists tracks={foundArtists} /></section>}
        {playlists.length > 0 && <section><SectionTitle title="Playlists" /><Playlists ids={playlists.map(p => p.id)} /></section>}
      </>}
  </div>;
}
export function LibraryPage() {
  const { library } = useLibrary();
  const { albums, artists, recent } = useCollections();
  const ui = useUI();
  const [tab, setTab] = useState("Músicas");
  const tabs = ["Músicas", "Favoritas", "Álbuns", "Artistas", "Playlists", "Histórico"];
  const selected = tab === "Favoritas" ? library.tracks.filter(t => library.favorites.includes(t.id)) : tab === "Histórico" ? recent : library.tracks;
  return <div className="page-content"><div className="page-intro"><span className="eyebrow">Coleção pessoal</span><h1>Biblioteca</h1><p>Suas músicas e suas seleções em um só lugar.</p></div>
    <div className="tabs">{tabs.map(t => <button key={t} className={tab === t ? "active" : ""} onClick={() => setTab(t)}>{t}</button>)}</div>
    <div className="section-title"><h2>{tab}</h2><button className="wave-secondary" onClick={tab === "Playlists" ? () => ui.playlist() : ui.importFiles}>{tab === "Playlists" ? "Nova playlist" : "Importar músicas"}</button></div>
    {tab === "Álbuns" ? (albums.length ? <Albums tracks={albums.filter(t => library.savedAlbums.includes(albumKey(t)))} /> : <Empty title="Nenhum álbum" text="Importe músicas para criar sua coleção de álbuns." />) :
      tab === "Artistas" ? (artists.length ? <Artists tracks={artists.filter(t => library.followedArtists.includes(t.artist))} /> : <Empty title="Nenhum artista seguido" text="Abra um artista para segui-lo." />) :
      tab === "Playlists" ? (library.playlists.length ? <Playlists /> : <Empty title="Nenhuma playlist" text="Crie uma seleção com suas músicas." action="Criar playlist" onAction={() => ui.playlist()} />) :
      selected.length ? <TrackList tracks={selected} /> : <Empty title="Nada por aqui ainda" text="Importe músicas ou comece a ouvir para preencher esta seção." action="Importar músicas" onAction={ui.importFiles} />}
    {tab === "Álbuns" && albums.length > 0 && !library.savedAlbums.length && <Empty title="Nenhum álbum salvo" text="Abra um álbum e selecione Salvar álbum." />}
    {tab === "Artistas" && artists.length > 0 && !library.followedArtists.length && <Empty title="Nenhum artista seguido" text="Abra um artista para segui-lo." />}
  </div>;
}
export function RecentPage() {
  const { recent } = useCollections();
  return <div className="page-content"><div className="page-intro"><span className="eyebrow">Histórico</span><h1>Tocadas recentemente</h1></div>
    {recent.length ? <TrackList tracks={recent} /> : <Empty title="Nenhuma reprodução ainda" text="Suas músicas reproduzidas aparecerão aqui." />}</div>;
}
export function RadioPage() {
  const { library } = useLibrary(); const player = usePlayer(); const ui = useUI();
  function start() {
    const ids = library.tracks.map(t => t.id);
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    if (ids.length) player.play(ids[0], ids);
  }
  return <div className="page-content"><div className="detail-banner" style={{ backgroundImage: `linear-gradient(90deg,#101014 15%,#10101444),url(${art(2)})` }}>
    <Radio size={30} /><span className="eyebrow">Wave. Radio</span><h1>Rádio da biblioteca</h1><p>Uma sequência aleatória das músicas que você importou.</p>
    <button className="wave-primary" onClick={library.tracks.length ? start : ui.importFiles}><Play size={17} /> {library.tracks.length ? "Iniciar rádio" : "Importar músicas"}</button>
  </div></div>;
}
export function PlaylistsPage() {
  const { library } = useLibrary(); const ui = useUI();
  return <div className="page-content"><div className="page-intro"><span className="eyebrow">Seleções</span><h1>Playlists</h1><p>Organize suas músicas em coleções.</p></div>
    <button className="wave-primary" onClick={() => ui.playlist()}><ListMusic size={17} /> Nova playlist</button>
    {library.playlists.length ? <section><SectionTitle title="Suas playlists" /><Playlists /></section> : <Empty title="Crie sua primeira playlist" text="Escolha um nome, uma capa e suas músicas favoritas." />}</div>;
}
export function TracksPage() {
  const { library } = useLibrary(); const ui = useUI();
  return <div className="page-content"><div className="page-intro"><span className="eyebrow">Coleção</span><h1>Músicas</h1></div>
    {library.tracks.length ? <TrackList tracks={library.tracks} /> : <Empty title="Nenhuma música" text="Adicione arquivos de áudio locais." action="Importar músicas" onAction={ui.importFiles} />}</div>;
}
export function ArtistsPage() {
  const { artists } = useCollections();
  return <div className="page-content"><div className="page-intro"><span className="eyebrow">Coleção</span><h1>Artistas</h1></div>{artists.length ? <Artists tracks={artists} /> : <Empty title="Nenhum artista" text="Os artistas das músicas importadas aparecerão aqui." />}</div>;
}
export function AlbumsPage() {
  const { albums } = useCollections();
  return <div className="page-content"><div className="page-intro"><span className="eyebrow">Coleção</span><h1>Álbuns</h1></div>{albums.length ? <Albums tracks={albums} /> : <Empty title="Nenhum álbum" text="Os álbuns das músicas importadas aparecerão aqui." />}</div>;
}
