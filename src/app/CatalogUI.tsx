import { useEffect, useState } from "react";
import { Disc3, Music2, Play, UserRound } from "lucide-react";
import { usePlayer } from "./PlayerProvider";
import { TrackMenuButton } from "./TrackMenuButton";
import { toExternalTrack } from "../services/externalAudio";
import {
  getDetail, useCatalogSearch, useChart, type CatalogAlbum, type CatalogArtist, type CatalogKind, type CatalogTrack,
} from "../services/musicApi";
import { go } from "./navigation";
import { SectionTitle } from "./Media";
import { time } from "./types";

const catalogPath = (kind: CatalogKind, id: number) => `/catalog/${kind}/${id}`;
function CatalogCard({ kind, id, cover, title, subtitle }: { kind: CatalogKind; id: number; cover: string; title: string; subtitle: string }) {
  return <button className="media-card" onClick={() => go(catalogPath(kind, id))}>
    <span className={`media-cover ${kind === "artist" ? "artist-cover" : ""}`}>
      {cover ? <img src={cover} alt="" loading="lazy" /> : <span className="cover-placeholder">{kind === "artist" ? <UserRound /> : <Disc3 />}</span>}
    </span><strong>{title}</strong><small>{subtitle}</small>
  </button>;
}
function TrackCards({ tracks }: { tracks: CatalogTrack[] }) {
  const player = usePlayer();
  return <div className="media-grid editorial-cards">{tracks.map(t => {
    const track = toExternalTrack(t);
    return (
      <div key={t.id} className="media-card track-card-wrap">
        <button className="track-card-open" onClick={() => player.playExternal(track)}>
          <span className="media-cover">
            {t.album?.cover ? <img src={t.album.cover} alt="" loading="lazy" /> : <span className="cover-placeholder"><Disc3 /></span>}
            <span className="card-arrow" aria-hidden="true"><Play size={14} fill="currentColor" /></span>
          </span>
        </button>
        <div className="track-card-meta">
          <button className="track-card-text" onClick={() => player.playExternal(track)}>
            <strong>{t.title}</strong>
            <small>{t.artist?.name || "Artista"}</small>
          </button>
          <TrackMenuButton track={track} className="track-card-menu" />
        </div>
      </div>
    );
  })}</div>;
}
function AlbumCards({ albums }: { albums: CatalogAlbum[] }) {
  return <div className="media-grid editorial-cards">{albums.map(a => <CatalogCard key={a.id} kind="album" id={a.id}
    cover={a.cover} title={a.title} subtitle={a.artist?.name || "Álbum"} />)}</div>;
}
function ArtistCards({ artists }: { artists: CatalogArtist[] }) {
  return <div className="media-grid editorial-cards">{artists.map(a => <CatalogCard key={a.id} kind="artist" id={a.id}
    cover={a.picture} title={a.name} subtitle="Artista" />)}</div>;
}
export function CatalogShowcase() {
  const { data, state, retry } = useChart();
  if (state === "loading") return <section><SectionTitle title="Em alta no Deezer" /><p className="muted">Carregando catálogo…</p></section>;
  if (state === "error") return <section><SectionTitle title="Em alta no Deezer" /><p className="muted">Catálogo indisponível. <button className="section-link" onClick={retry}>Tentar novamente</button></p></section>;
  return <>
    {data.tracks.length > 0 && <section><SectionTitle eyebrow="Deezer · Paradas" title="Músicas em alta" /><TrackCards tracks={data.tracks.slice(0, 5)} /></section>}
    {data.albums.length > 0 && <section><SectionTitle title="Álbuns em alta" /><AlbumCards albums={data.albums.slice(0, 5)} /></section>}
    {data.artists.length > 0 && <section><SectionTitle title="Artistas em alta" /><ArtistCards artists={data.artists.slice(0, 5)} /></section>}
  </>;
}
import { searchScore } from "./searchMatching";

export function CatalogSearchResults({ query }: { query: string }) {
  const { data, state } = useCatalogSearch(query);
  if (state === "idle") return null;
  if (state === "loading") return <section><SectionTitle title="Catálogo Deezer" /><p className="muted">Pesquisando…</p></section>;
  if (state === "error") return <section><SectionTitle title="Catálogo Deezer" /><p className="muted">Não foi possível consultar o catálogo. Tente outra pesquisa.</p></section>;
  if (!data.tracks.length && !data.albums.length && !data.artists.length) return <section><p className="muted">Nenhum resultado no Deezer.</p></section>;
  const sortedTracks = [...data.tracks].sort((a, b) => searchScore(query, a.title, a.artist?.name || "") - searchScore(query, b.title, b.artist?.name || ""));
  const topArtist = [...data.artists].sort((a, b) => searchScore(query, a.name) - searchScore(query, b.name))[0];
  const highlightArtist = topArtist && searchScore(query, topArtist.name) <= 1.6 ? topArtist : null;
  return <>
    {highlightArtist && (
      <section className="featured-artist-glass liquid-glass">
        <button className="featured-artist-main" onClick={() => go(catalogPath("artist", highlightArtist.id))}>
          {highlightArtist.picture ? <img src={highlightArtist.picture} alt={highlightArtist.name} /> : <span className="cover-placeholder"><UserRound /></span>}
          <span><small className="eyebrow">Artista em destaque · Deezer</small><strong>{highlightArtist.name}</strong><small>Ver principais músicas e álbuns</small></span>
        </button>
      </section>
    )}
    {sortedTracks.length > 0 && <section><SectionTitle title="Músicas · Deezer" /><TrackCards tracks={sortedTracks} /></section>}
    {data.albums.length > 0 && <section><SectionTitle title="Álbuns · Deezer" /><AlbumCards albums={data.albums} /></section>}
    {data.artists.length > 0 && <section><SectionTitle title="Artistas · Deezer" /><ArtistCards artists={data.artists} /></section>}
  </>;
}
export { WaveSearchBox as CatalogSearchBox } from "./WaveSearchBox";
export function CatalogDetailPage({ path }: { path: string }) {
  const [, , rawKind, rawId] = path.split("/");
  const kind = rawKind as CatalogKind;
  const [data, setData] = useState<Awaited<ReturnType<typeof getDetail>>>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const player = usePlayer();
  useEffect(() => {
    if (!["track", "album", "artist"].includes(kind) || !/^\d+$/.test(rawId || "")) { setFailed(true); return; }
    const controller = new AbortController();
    setData(undefined); setFailed(false);
    getDetail(kind, rawId, controller.signal).then(setData).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [kind, rawId, attempt]);
  if (failed) return <div className="page-content"><p className="muted">Não foi possível abrir este item.</p><button className="aura-pill" onClick={() => setAttempt(n => n + 1)}>Tentar novamente</button></div>;
  if (!data) return <p className="muted">Carregando catálogo…</p>;
  const item = data.item;
  const title = "title" in item ? item.title : item.name;
  const cover = "cover" in item ? item.cover : "picture" in item ? item.picture : item.album?.cover;
  return <div className="page-content">
    <section className="catalog-detail">
      {cover ? <img src={cover} alt="" /> : <span className="cover-placeholder"><Music2 /></span>}
      <div>{kind !== "track" && <span className="eyebrow">Deezer · {kind === "album" ? "Álbum" : "Artista"}</span>}
        <h2>{title}</h2>
        {"artist" in item && item.artist && <p>{item.artist.name}</p>}
      </div>
    </section>
    {data.tracks.length > 0 && <section><SectionTitle title="Músicas" /><div className="catalog-track-list">{data.tracks.map(t => {
      const track = toExternalTrack(t);
      return (
        <div key={t.id} className="catalog-track-row">
          <button onClick={() => player.playExternal(track)}><span>{t.title}<small>{t.artist?.name}</small></span><time>{time(t.duration)}</time></button>
          <TrackMenuButton track={track} />
        </div>
      );
    })}</div></section>}
    {data.albums.length > 0 && <section><SectionTitle title="Álbuns" /><AlbumCards albums={data.albums} /></section>}
  </div>;
}
