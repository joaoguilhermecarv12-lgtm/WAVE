import { useState } from "react";
import { ArrowRight, AudioLines, Music2, Play } from "lucide-react";
import { useLibrary } from "./LibraryProvider";
import { usePlayer } from "./PlayerProvider";
import { useUI } from "./UIProvider";
import { Empty, MediaCard, SectionTitle } from "./Media";
import { albumKey, genres, type Track } from "./types";
import { detailPath, go } from "./navigation";
import { CatalogShowcase } from "./CatalogUI";

const editorial = (n: number) => `/aura-editorial/image_${n}.png`;
const genreImages: Record<string, number> = { "Eletrônica": 1, "Hip-hop": 3, "Pagode": 4, "Lo-Fi": 5, "Rock": 6, "Acústico": 4 };
const moods = [
  { label: "Para você", genres: [] },
  { label: "Foco noturno", genres: ["Lo-Fi"] },
  { label: "Energia & treino", genres: ["Hip-hop", "Rock", "Eletrônica"] },
  { label: "Relaxar", genres: ["Acústico", "Lo-Fi", "Pagode"] },
];
function distinct(tracks: Track[], key: (t: Track) => string) {
  return [...new Map(tracks.map(t => [key(t), t])).values()];
}
export function EditorialHome() {
  const { library } = useLibrary();
  const player = usePlayer();
  const ui = useUI();
  const [mood, setMood] = useState(0);
  const recent = library.history.flatMap(id => library.tracks.filter(t => t.id === id));
  const featured = recent[0] || library.tracks[0];
  const signals = [...recent, ...library.tracks.filter(t => library.favorites.includes(t.id))];
  const artistScores = new Map<string, number>(), genreScores = new Map<string, number>();
  for (const t of signals) {
    artistScores.set(t.artist, (artistScores.get(t.artist) || 0) + 2);
    if (t.genre) genreScores.set(t.genre, (genreScores.get(t.genre) || 0) + 1);
  }
  const score = (t: Track) => (artistScores.get(t.artist) || 0) + (genreScores.get(t.genre || "") || 0);
  const filtered = mood ? library.tracks.filter(t => moods[mood].genres.includes(t.genre || "")) :
    [...library.tracks].sort((a, b) => score(b) - score(a) || b.addedAt - a.addedAt);
  const albums = distinct(filtered, albumKey).slice(0, 10);
  const artists = distinct(filtered, t => t.artist).slice(0, 8);
  const ids = recent.map(t => t.id);
  return <div className="editorial-home">
    <div className="mood-pills" aria-label="Filtrar curadoria">
      {moods.map((m, i) => <button key={m.label} className={mood === i ? "active" : ""} aria-pressed={mood === i} onClick={() => setMood(i)}>{m.label}</button>)}
      <button onClick={() => go("/explore")}>Explorar gêneros</button>
    </div>
    <section className="aura-feature" style={{ backgroundImage: `linear-gradient(90deg,#0c0d10f5 0%,#0c0d10c9 32%,#0c0d1040 100%),url(${editorial(1)})` }}>
      <span className="feature-badge"><AudioLines size={15} /> AURA EDITORIAL</span>
      <div className="feature-art"><img src={featured?.cover || editorial(2)} alt="" /></div>
      <div className="feature-copy"><span className="eyebrow">{featured ? "Destaque da biblioteca" : "Curadoria AURA"}</span>
        <h2>{featured?.title || "Sua próxima descoberta"}</h2>
        <p>{featured ? `${featured.artist} · ${featured.album}` : "Explore sua coleção e encontre seu próximo som."}</p>
      </div>
      <div className="feature-actions">
        <button className="aura-primary" onClick={() => featured ? player.play(featured.id, library.tracks.map(t => t.id)) : ui.importFiles}>
          {featured ? <Play size={15} fill="currentColor" /> : <Music2 size={15} />} {featured ? "Ouvir agora" : "Importar músicas"}
        </button>
        <button className="aura-pill" onClick={() => featured ? go(detailPath("album", albumKey(featured))) : go("/explore")}>
          {featured ? "Ver álbum" : "Explorar"}
        </button>
      </div>
    </section>
    <section><SectionTitle title="Continue ouvindo" action={<button className="section-link" onClick={() => go("/recent")}>Histórico <ArrowRight size={14} /></button>} />
      {recent.length ? <div className="continue-grid">{recent.slice(0, 4).map(t => <button key={t.id} className="continue-card" onClick={() => player.play(t.id, ids)}>
        <img src={t.cover} alt="" /><span><strong>{t.title}</strong><small>{t.artist}</small></span><Play className="continue-play" size={16} />
      </button>)}</div> : <div className="inline-empty">Suas últimas reproduções aparecerão aqui.</div>}
    </section>
    <CatalogShowcase />
    <section><SectionTitle title="Feito para você" action={<button className="section-link" onClick={() => go("/explore")}>Explorar tudo <ArrowRight size={14} /></button>} />
      {albums.length ? <div className="media-grid editorial-cards">{albums.map(t => <MediaCard key={albumKey(t)} cover={t.cover} title={t.album} subtitle={t.artist}
        onOpen={() => go(detailPath("album", albumKey(t)))} />)}</div> :
        <div className="media-grid editorial-cards">{genres.slice(0, 5).map(g => <MediaCard key={g} cover={editorial(genreImages[g])}
          title={g} subtitle="Explorar gênero" onOpen={() => go(detailPath("genre", g))} />)}</div>}
    </section>
    {artists.length > 0 && <section><SectionTitle title="Artistas em destaque" /><div className="media-grid editorial-cards">
      {artists.map(t => <MediaCard key={t.artist} cover={t.cover} title={t.artist} subtitle="Artista" round onOpen={() => go(detailPath("artist", t.artist))} />)}
    </div></section>}
    {library.tracks.length > 0 ? <section><SectionTitle title="Adicionados recentemente" />
      <div className="continue-grid">{[...filtered].sort((a, b) => b.addedAt - a.addedAt).slice(0, 4).map(t => <button key={t.id} className="continue-card"
        onClick={() => player.play(t.id, filtered.map(x => x.id))}><img src={t.cover} alt="" /><span><strong>{t.title}</strong><small>{t.artist}</small></span></button>)}</div>
    </section> : <section><Empty title="Sua coleção começa aqui" text="Importe seus arquivos de áudio para ouvir neste navegador." action="Importar músicas" onAction={ui.importFiles} /></section>}
    {library.playlists.length > 0 && <section><SectionTitle title="Suas playlists" /><div className="media-grid editorial-cards">
      {library.playlists.map(p => <MediaCard key={p.id} cover={p.cover} title={p.name} subtitle={`${p.trackIds.length} músicas`} onOpen={() => go(detailPath("playlist", p.id))} />)}
    </div></section>}
  </div>;
}
