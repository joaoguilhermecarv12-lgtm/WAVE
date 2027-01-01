import { GenreCard } from "./GenreCards";
import { useEffect, useState } from "react";
import { EditorialHome } from "./EditorialHome";
import { CatalogShowcase } from "./CatalogUI";
import { ArrowRight, FolderPlus, ListMusic, Music2, Play, Plus, Radio, Search, Upload } from "lucide-react";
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
  return <div className="media-grid genre-grid">{genres.map(g => <GenreCard key={g} genre={g} />)}</div>;
}
export function HomePage() { return <EditorialHome />; }
export function ExplorePage() {
  const { library } = useLibrary();
  const { albums, artists } = useCollections();
  return <div className="page-content"><div className="page-intro"><span className="eyebrow">Descoberta</span><h1>Explorar</h1><p>Encontre gêneros e navegue pela sua coleção.</p></div>
    <CatalogShowcase />
    <section><SectionTitle title="Gêneros musicais" /><Genres /></section>
    {library.playlists.length > 0 && <section><SectionTitle title="Playlists" /><Playlists /></section>}
    {albums.length > 0 && <section><SectionTitle title="Álbuns" /><Albums tracks={albums} /></section>}
    {artists.length > 0 && <section><SectionTitle title="Artistas" /><Artists tracks={artists} /></section>}
    {library.tracks.length > 0 && <section><SectionTitle title="Adicionadas recentemente" /><TrackList tracks={library.tracks.slice(0, 12)} /></section>}
  </div>;
}
export { SearchExperience as SearchPage } from "./SearchExperience";
import { useAuth } from "@/auth/AuthProvider";
import { listDownloads } from "@/lib/downloads";

export function LibraryPage({ initialTab = "Músicas" }: { initialTab?: string }) {
  const { library } = useLibrary();
  const { user } = useAuth();
  const { albums, artists, recent } = useCollections();
  const ui = useUI();
  const [tab, setTab] = useState(initialTab);
  const [createOpen, setCreateOpen] = useState(false);
  const [downloads, setDownloads] = useState(() => listDownloads(user?.id));
  useEffect(() => {
    const sync = () => setDownloads(listDownloads(user?.id));
    sync();
    window.addEventListener("wave-downloads-updated", sync);
    return () => window.removeEventListener("wave-downloads-updated", sync);
  }, [user?.id]);
  const tabs = ["Músicas", "Favoritas", "Downloads", "Álbuns", "Artistas", "Playlists", "Histórico"];
  const selected = tab === "Favoritas" ? library.tracks.filter(t => library.favorites.includes(t.id))
    : tab === "Downloads" ? downloads
    : tab === "Histórico" ? recent
    : library.tracks;
  return <div className="page-content"><div className="page-intro"><span className="eyebrow">Coleção pessoal</span><h1>Biblioteca</h1><p>Suas músicas e suas seleções em um só lugar.</p></div>
    <div className="tabs">{tabs.map(t => <button key={t} className={tab === t ? "active" : ""} onClick={() => setTab(t)}>{t}</button>)}</div>
    <div className="section-title"><h2>{tab}</h2>
      <div className="create-menu-wrap">
        <button type="button" className="wave-secondary" aria-expanded={createOpen} onClick={() => setCreateOpen(v => !v)}><Plus size={15} /> Criar</button>
        {createOpen && (
          <div className="create-popover liquid-glass" role="menu">
            <button type="button" className="track-menu-item" onClick={() => { setCreateOpen(false); ui.playlist(); }}>
              <ListMusic size={16} /><span>Playlist</span>
            </button>
            <button type="button" className="track-menu-item" onClick={() => { setCreateOpen(false); ui.importFiles(); }}>
              <Upload size={16} /><span>Importar arquivos locais</span>
            </button>
            <button type="button" className="track-menu-item is-disabled" disabled aria-disabled="true">
              <FolderPlus size={16} /><span>Pasta</span><small className="track-menu-badge">Em breve</small>
            </button>
          </div>
        )}
      </div>
    </div>
    {tab === "Álbuns" ? (albums.length ? <Albums tracks={[...albums.filter(t => library.savedAlbums.includes(albumKey(t))), ...albums.filter(t => !library.savedAlbums.includes(albumKey(t)))]} /> : <Empty title="Nenhum álbum" text="Ouça ou importe músicas para preencher seus álbuns." />) :
      tab === "Artistas" ? (artists.length ? <Artists tracks={[...artists.filter(t => library.followedArtists.includes(t.artist)), ...artists.filter(t => !library.followedArtists.includes(t.artist))]} /> : <Empty title="Nenhum artista" text="Ouça ou importe músicas para ver seus artistas aqui." />) :
      tab === "Playlists" ? (library.playlists.length ? <Playlists /> : <Empty title="Nenhuma playlist" text="Crie uma seleção com suas músicas." action="Criar playlist" onAction={() => ui.playlist()} />) :
      selected.length ? <TrackList tracks={selected} /> : <Empty title="Nada por aqui ainda" text="Importe músicas ou comece a ouvir para preencher esta seção." action="Importar músicas" onAction={ui.importFiles} />}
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
    <Radio size={30} /><span className="eyebrow">AURA Rádio</span><h1>Rádio da biblioteca</h1><p>Uma sequência aleatória das músicas que você importou.</p>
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
