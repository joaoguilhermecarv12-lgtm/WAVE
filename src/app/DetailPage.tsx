import { Heart, ListPlus, Pencil, Play, Trash2, UserPlus, Disc3 } from "lucide-react";
import { Empty, MediaCard, SectionTitle, TrackList } from "./Media";
import { useLibrary } from "./LibraryProvider";
import { usePlayer } from "./PlayerProvider";
import { useUI } from "./UIProvider";
import { decodePart, detailPath, go } from "./navigation";
import { albumKey, art, genres } from "./types";

export function DetailPage({ path }: { path: string }) {
  const [kind, part] = path.split("/").filter(Boolean);
  const key = decodePart(part);
  const { library, update, notify } = useLibrary();
  const player = usePlayer();
  const ui = useUI();
  const playlist = kind === "playlist" ? library.playlists.find(p => p.id === key) : undefined;
  const track = kind === "track" ? library.tracks.find(t => t.id === key) : undefined;
  const tracks = playlist ? playlist.trackIds.flatMap(id => library.tracks.filter(t => t.id === id)) :
    kind === "album" ? library.tracks.filter(t => albumKey(t) === key) :
    kind === "artist" ? library.tracks.filter(t => t.artist === key) :
    kind === "genre" ? library.tracks.filter(t => t.genre === key) : track ? [track] : [];
  const first = tracks[0];
  const valid = Boolean(playlist || first || (kind === "genre" && genres.includes(key)));
  if (!valid) return <div className="page-content"><Empty title="Página não encontrada" text="Volte ao início para continuar." action="Ir ao início" onAction={() => go("/app")} /></div>;
  const title = playlist?.name || (kind === "album" ? first?.album : kind === "artist" ? first?.artist : kind === "track" ? track?.title : key) || "";
  const cover = playlist?.cover || first?.cover || art(genres.indexOf(key) + 1);
  const saved = kind === "album" ? library.savedAlbums.includes(key) : library.followedArtists.includes(key);
  const ids = tracks.map(t => t.id);
  const artistAlbums = kind === "artist" ? [...new Map(tracks.map(t => [albumKey(t), t])).values()] : [];
  const related = kind === "artist" ? library.playlists.filter(p => p.trackIds.some(id => ids.includes(id))) : [];
  return <div className="page-content">
    <div className="detail-banner" style={{ backgroundImage: `linear-gradient(90deg,#111115f5 20%,#11111580 65%,#11111535),url(${cover})` }}>
      <span className="eyebrow">{({ playlist: "Playlist", album: "Álbum", artist: "Artista", track: "Música", genre: "Gênero" } as Record<string, string>)[kind] || "Coleção"}</span>
      <h1>{title}</h1><p>{playlist?.description || (kind === "album" || kind === "track" ? [first?.artist, first?.year].filter(Boolean).join(" · ") : `${tracks.length} música(s) na biblioteca`)}</p>
      <div className="hero-buttons">
        <button className="wave-primary" disabled={!ids.length} onClick={() => player.play(ids[0], ids)}><Play size={16} fill="currentColor" /> Reproduzir</button>
        {(kind === "album" || kind === "artist") && <button className="wave-secondary" onClick={() => update(old => kind === "album" ?
          { ...old, savedAlbums: saved ? old.savedAlbums.filter(x => x !== key) : [...old.savedAlbums, key] } :
          { ...old, followedArtists: saved ? old.followedArtists.filter(x => x !== key) : [...old.followedArtists, key] })}>
          {kind === "album" ? <Heart size={16} /> : <UserPlus size={16} />}{saved ? "Remover" : kind === "album" ? "Salvar álbum" : "Seguir artista"}</button>}
        {playlist && <><button className="wave-secondary" onClick={() => ui.playlist(playlist)}><Pencil size={16} /> Editar</button>
          <button className="wave-secondary" onClick={() => {
            if (window.confirm("Excluir esta playlist? As músicas continuarão na biblioteca.")) {
              update(old => ({ ...old, playlists: old.playlists.filter(p => p.id !== playlist.id) })); notify("Playlist excluída."); go("/playlists");
            }
          }}><Trash2 size={16} /> Excluir</button></>}
        {track && <><button className="wave-secondary" onClick={() => player.enqueue(track.id)}><ListPlus size={16} /> Fila</button>
          <button className="wave-secondary" onClick={() => ui.addToPlaylist(track.id)}>Adicionar à playlist</button></>}
      </div>
    </div>
    {kind === "artist" && first && <button className="section-link" onClick={() => go(detailPath("album", albumKey(first)))}><Disc3 size={16} /> Ver álbum</button>}
    <section><SectionTitle title={kind === "artist" ? "Músicas do artista" : "Faixas"} />
      {tracks.length ? <TrackList tracks={tracks} /> : <Empty title="Sem faixas" text={playlist ? "Edite a playlist para adicionar músicas." : "Edite o gênero das músicas na biblioteca para preencher esta seção."} />}</section>
    {artistAlbums.length > 0 && <section><SectionTitle title="Álbuns" /><div className="media-grid">{artistAlbums.map(t =>
      <MediaCard key={albumKey(t)} cover={t.cover} title={t.album} subtitle={t.artist} onOpen={() => go(detailPath("album", albumKey(t)))} />)}</div></section>}
    {related.length > 0 && <section><SectionTitle title="Playlists relacionadas" /><div className="media-grid">{related.map(p =>
      <MediaCard key={p.id} cover={p.cover} title={p.name} subtitle={`${p.trackIds.length} músicas`} onOpen={() => go(detailPath("playlist", p.id))} />)}</div></section>}
  </div>;
}
