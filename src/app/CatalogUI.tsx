import { useEffect, useState } from "react";
import { ArrowUpRight, Disc3, Music2, Search, UserRound } from "lucide-react";
import {
  getDetail, useCatalogSearch, useChart, type CatalogAlbum, type CatalogArtist, type CatalogKind, type CatalogTrack,
} from "../services/musicApi";
import { go } from "./navigation";
import { SectionTitle } from "./Media";
import { time } from "./types";

const catalogPath = (kind: CatalogKind, id: number) => `/catalog/${kind}/${id}`;
const deezerLink = (kind: CatalogKind, id: number) => `https://www.deezer.com/${kind}/${id}`;
function CatalogCard({ kind, id, cover, title, subtitle }: { kind: CatalogKind; id: number; cover: string; title: string; subtitle: string }) {
  return <button className="media-card" onClick={() => go(catalogPath(kind, id))}>
    <span className={`media-cover ${kind === "artist" ? "artist-cover" : ""}`}>
      {cover ? <img src={cover} alt="" loading="lazy" /> : <span className="cover-placeholder">{kind === "artist" ? <UserRound /> : <Disc3 />}</span>}
    </span><strong>{title}</strong><small>{subtitle}</small>
  </button>;
}
function TrackCards({ tracks }: { tracks: CatalogTrack[] }) {
  return <div className="media-grid editorial-cards">{tracks.map(t => <CatalogCard key={t.id} kind="track" id={t.id}
    cover={t.album?.cover || ""} title={t.title} subtitle={t.artist?.name || "Artista"} />)}</div>;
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
export function CatalogSearchResults({ query }: { query: string }) {
  const { data, state } = useCatalogSearch(query);
  if (state === "idle") return null;
  if (state === "loading") return <section><SectionTitle title="Catálogo Deezer" /><p className="muted">Pesquisando…</p></section>;
  if (state === "error") return <section><SectionTitle title="Catálogo Deezer" /><p className="muted">Não foi possível consultar o catálogo. Tente outra pesquisa.</p></section>;
  if (!data.tracks.length && !data.albums.length && !data.artists.length) return <section><p className="muted">Nenhum resultado no Deezer.</p></section>;
  return <>
    {data.tracks.length > 0 && <section><SectionTitle title="Músicas · Deezer" /><TrackCards tracks={data.tracks} /></section>}
    {data.albums.length > 0 && <section><SectionTitle title="Álbuns · Deezer" /><AlbumCards albums={data.albums} /></section>}
    {data.artists.length > 0 && <section><SectionTitle title="Artistas · Deezer" /><ArtistCards artists={data.artists} /></section>}
  </>;
}
export function CatalogSearchBox() {
  const [value, setValue] = useState("");
  const [focused, setFocused] = useState(false);
  const { data, state } = useCatalogSearch(focused ? value : "");
  function submit() {
    const q = value.trim();
    go(q ? `/search?q=${encodeURIComponent(q)}` : "/search"); setFocused(false);
  }
  const suggestions = [
    ...data.tracks.slice(0, 3).map(t => ({ kind: "track" as const, id: t.id, label: t.title })),
    ...data.albums.slice(0, 2).map(t => ({ kind: "album" as const, id: t.id, label: t.title })),
    ...data.artists.slice(0, 2).map(t => ({ kind: "artist" as const, id: t.id, label: t.name })),
  ];
  return <form className="catalog-search" role="search" onSubmit={e => { e.preventDefault(); submit(); }}
    onKeyDown={e => { if (e.key === "Escape") { setValue(""); setFocused(false); e.currentTarget.querySelector("input")?.blur(); } }}
    onFocus={() => setFocused(true)} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false); }}>
    <Search size={15} /><input aria-label="Pesquisar músicas" placeholder="Pesquisar" value={value} onChange={e => setValue(e.target.value)} />
    {focused && value.trim().length >= 2 && <div className="search-suggestions">
      {state === "loading" && <span>Pesquisando…</span>}
      {state === "error" && <span>Catálogo indisponível</span>}
      {state === "ready" && !suggestions.length && <span>Sem resultados</span>}
      {suggestions.map(s => <button type="button" key={`${s.kind}-${s.id}`} onClick={() => {
        go(catalogPath(s.kind, s.id)); setFocused(false);
      }}><small>{s.kind === "track" ? "Música" : s.kind === "album" ? "Álbum" : "Artista"}</small>{s.label}</button>)}
      <button type="submit">Ver todos os resultados</button>
    </div>}
  </form>;
}
export function CatalogDetailPage({ path }: { path: string }) {
  const [, , rawKind, rawId] = path.split("/");
  const kind = rawKind as CatalogKind;
  const [data, setData] = useState<Awaited<ReturnType<typeof getDetail>>>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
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
      <div><span className="eyebrow">Deezer · {kind === "track" ? "Música" : kind === "album" ? "Álbum" : "Artista"}</span>
        <h2>{title}</h2>
        {"artist" in item && item.artist && <p>{item.artist.name}</p>}
        {kind === "track" && <p>Reprodução externa indisponível neste player. Você pode importar um arquivo local.</p>}
        <a className="aura-pill" href={deezerLink(kind, Number(rawId))} target="_blank" rel="noreferrer">Abrir no Deezer <ArrowUpRight size={15} /></a>
      </div>
    </section>
    {data.tracks.length > 0 && <section><SectionTitle title="Músicas" /><div className="catalog-track-list">{data.tracks.map(t =>
      <button key={t.id} onClick={() => go(catalogPath("track", t.id))}><span>{t.title}<small>{t.artist?.name}</small></span><time>{time(t.duration)}</time></button>)}</div></section>}
    {data.albums.length > 0 && <section><SectionTitle title="Álbuns" /><AlbumCards albums={data.albums} /></section>}
  </div>;
}
