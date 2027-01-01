import { useState } from "react";
import { Check, Disc3, Heart, LayoutList, ListPlus, Lock, Pencil, Play, Plus, Rows3, Search, Trash2, UserPlus } from "lucide-react";
import { Empty, MediaCard, SectionTitle, TrackList } from "./Media";
import { useLibrary } from "./LibraryProvider";
import { usePlayer } from "./PlayerProvider";
import { useUI } from "./UIProvider";
import { useAuth } from "@/auth/AuthProvider";
import { useCatalogSearch } from "../services/musicApi";
import { toExternalTrack } from "../services/externalAudio";
import { decodePart, detailPath, go } from "./navigation";
import { albumKey, art, genres, type Track } from "./types";

export function DetailPage({ path }: { path: string }) {
  const [kind, part] = path.split("/").filter(Boolean);
  const key = decodePart(part);
  const { library, update, notify } = useLibrary();
  const { user } = useAuth();
  const player = usePlayer();
  const ui = useUI();
  const [compact, setCompact] = useState(false);
  const [inlineOpen, setInlineOpen] = useState(false);
  const [inlineQuery, setInlineQuery] = useState("");
  const catalog = useCatalogSearch(inlineQuery.trim().length >= 2 ? inlineQuery : "");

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
  const owner = user?.user_metadata?.full_name || user?.email?.split("@")[0] || "Você";

  const addTrackToPlaylist = (t: Track) => {
    if (!playlist) return;
    if (playlist.trackIds.includes(t.id)) return;
    update(old => ({
      ...old,
      tracks: old.tracks.some(x => x.id === t.id) ? old.tracks : [t, ...old.tracks],
      playlists: old.playlists.map(p => p.id === playlist.id ? { ...p, trackIds: [...p.trackIds, t.id] } : p),
    }));
    notify(`"${t.title}" adicionada à playlist.`);
  };

  const showInline = Boolean(playlist && (inlineOpen || tracks.length === 0));

  return <div className={`page-content ${compact ? "is-compact-list" : ""}`}>
    <div className="detail-banner" style={{ backgroundImage: `linear-gradient(90deg,#111115f5 20%,#11111580 65%,#11111535),url(${cover})` }}>
      <span className="eyebrow" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
        {playlist ? <><Lock size={11} /> Playlist privada · {owner}</> : ({ album: "Álbum", artist: "Artista", track: "Música", genre: "Gênero" } as Record<string, string>)[kind] || "Coleção"}
      </span>
      <h1>{title}</h1>
      <p>{playlist?.description || (kind === "album" || kind === "track" ? [first?.artist, first?.year].filter(Boolean).join(" · ") : `${tracks.length} música(s)`)}{playlist ? ` · ${tracks.length} música(s)` : ""}</p>
      <div className="hero-buttons">
        <button className="wave-primary" disabled={!ids.length} onClick={() => player.play(ids[0], ids)}><Play size={16} fill="currentColor" /> Reproduzir</button>
        {(kind === "album" || kind === "artist") && <button className="wave-secondary" onClick={() => update(old => kind === "album" ?
          { ...old, savedAlbums: saved ? old.savedAlbums.filter(x => x !== key) : [...old.savedAlbums, key] } :
          { ...old, followedArtists: saved ? old.followedArtists.filter(x => x !== key) : [...old.followedArtists, key] })}>
          {kind === "album" ? <Heart size={16} /> : <UserPlus size={16} />}{saved ? "Remover" : kind === "album" ? "Salvar álbum" : "Seguir artista"}</button>}
        {playlist && <>
          <button className="wave-secondary" onClick={() => setInlineOpen(v => !v)}><Plus size={16} /> Adicionar</button>
          <button className="wave-secondary" onClick={() => ui.playlist(playlist)}><Pencil size={16} /> Editar detalhes</button>
          <button className="wave-secondary" aria-pressed={compact} onClick={() => setCompact(v => !v)}>
            {compact ? <LayoutList size={16} /> : <Rows3 size={16} />} {compact ? "Lista" : "Compacta"}
          </button>
          <button className="wave-secondary" onClick={() => {
            if (window.confirm("Excluir esta playlist? As músicas continuarão na biblioteca.")) {
              update(old => ({ ...old, playlists: old.playlists.filter(p => p.id !== playlist.id) })); notify("Playlist excluída."); go("/playlists");
            }
          }}><Trash2 size={16} /> Excluir</button>
        </>}
        {track && <><button className="wave-secondary" onClick={() => player.enqueue(track.id)}><ListPlus size={16} /> Fila</button>
          <button className="wave-secondary" onClick={() => ui.addToPlaylist(track.id)}>Adicionar à playlist</button></>}
      </div>
    </div>

    {kind === "artist" && first && <button className="section-link" onClick={() => go(detailPath("album", albumKey(first)))}><Disc3 size={16} /> Ver álbum</button>}

    <section><SectionTitle title={kind === "artist" ? "Músicas do artista" : "Faixas"} />
      {tracks.length ? <TrackList tracks={tracks} /> : <Empty title="Playlist vazia" text={playlist ? "Use a busca rápida abaixo para adicionar músicas." : "Edite o gênero das músicas na biblioteca para preencher esta seção."} />}
    </section>

    {showInline && playlist && (
      <section className="playlist-inline-add liquid-glass">
        <div className="playlist-section-head">
          <strong>Adicionar músicas à playlist</strong>
          {tracks.length > 0 && <button type="button" className="section-link" onClick={() => setInlineOpen(false)}>Fechar</button>}
        </div>
        <div className="search-field-glass" style={{ maxWidth: 520, margin: 0, height: 42 }}>
          <Search size={16} aria-hidden="true" />
          <input
            value={inlineQuery}
            onChange={e => setInlineQuery(e.target.value)}
            placeholder="Buscar músicas no catálogo…"
            aria-label="Buscar músicas para adicionar à playlist"
          />
        </div>
        {catalog.state === "loading" && <p className="muted">Buscando…</p>}
        <div className="edit-list playlist-picker-list">
          {catalog.data.tracks.slice(0, 8).map(ct => {
            const ext = toExternalTrack(ct);
            const already = playlist.trackIds.includes(ext.id);
            return (
              <div key={ext.id}>
                <span><strong>{ext.title}</strong><small className="muted"> · {ext.artist}</small></span>
                <button type="button" className={already ? "wave-primary" : "aura-pill"} disabled={already} onClick={() => addTrackToPlaylist(ext)}>
                  {already ? <><Check size={13} /> Na playlist</> : <><Plus size={13} /> Adicionar</>}
                </button>
              </div>
            );
          })}
          {!inlineQuery.trim() && library.tracks.filter(t => !playlist.trackIds.includes(t.id)).slice(0, 6).map(lt => (
            <div key={lt.id}>
              <span><strong>{lt.title}</strong><small className="muted"> · {lt.artist}</small></span>
              <button type="button" className="aura-pill" onClick={() => addTrackToPlaylist(lt)}><Plus size={13} /> Adicionar</button>
            </div>
          ))}
        </div>
      </section>
    )}

    {artistAlbums.length > 0 && <section><SectionTitle title="Álbuns" /><div className="media-grid">{artistAlbums.map(t =>
      <MediaCard key={albumKey(t)} cover={t.cover} title={t.album} subtitle={t.artist} onOpen={() => go(detailPath("album", albumKey(t)))} />)}</div></section>}
    {related.length > 0 && <section><SectionTitle title="Playlists relacionadas" /><div className="media-grid">{related.map(p =>
      <MediaCard key={p.id} cover={p.cover} title={p.name} subtitle={`${p.trackIds.length} músicas`} onOpen={() => go(detailPath("playlist", p.id))} />)}</div></section>}
  </div>;
}
