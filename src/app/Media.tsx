import { Heart, Play } from "lucide-react";
import { useLibrary } from "./LibraryProvider";
import { usePlayer } from "./PlayerProvider";
import { TrackMenuButton } from "./TrackMenuButton";
import { time, type Track } from "./types";

export function TrackRow({ track, list }: { track: Track; list: string[] }) {
  const { library, update } = useLibrary();
  const player = usePlayer();
  const favorite = library.favorites.includes(track.id);
  return <div className={`track-row ${player.current?.id === track.id ? "current" : ""}`}>
    <button className="track-main" onClick={() => player.play(track.id, list)} aria-label={`Reproduzir ${track.title}`}>
      <span className="track-cover"><img src={track.cover} alt="" /><Play size={16} fill="currentColor" /></span>
      <span><strong>{track.title}</strong><small>{track.artist}{track.postedBy ? ` · Postado por ${track.postedBy}` : ""}</small></span>
    </button>
    <span className="track-time">{track.duration ? time(track.duration) : "—"}</span>
    <button className={`round-icon ${favorite ? "is-on" : ""}`} aria-label={favorite ? "Remover dos favoritos" : "Favoritar"} onClick={() => update(old => ({ ...old, favorites: favorite ? old.favorites.filter(id => id !== track.id) : [...old.favorites, track.id] }))}><Heart size={17} fill={favorite ? "currentColor" : "none"} /></button>
    <TrackMenuButton track={track} isLocal />
  </div>;
}
export function TrackList({ tracks }: { tracks: Track[] }) {
  const ids = tracks.map(t => t.id);
  return <div className="track-list">{tracks.map(t => <TrackRow key={t.id} track={t} list={ids} />)}</div>;
}
export function MediaCard({ cover, title, subtitle, onOpen, round = false }: {
  cover: string; title: string; subtitle: string; onOpen: () => void; round?: boolean;
}) {
  return <button className={`media-card ${round ? "round-card" : ""}`} onClick={onOpen}>
    <span className="media-cover"><img src={cover} alt="" loading="lazy" /><span className="card-arrow">↗</span></span>
    <strong>{title}</strong><small>{subtitle}</small>
  </button>;
}
export function SectionTitle({ eyebrow, title, action }: { eyebrow?: string; title: string; action?: React.ReactNode }) {
  return <div className="section-title"><div>{eyebrow && <span className="eyebrow">{eyebrow}</span>}<h2>{title}</h2></div>{action}</div>;
}
export function Empty({ title, text, action, onAction }: { title: string; text: string; action?: string; onAction?: () => void }) {
  return <div className="empty-state"><strong>{title}</strong><p>{text}</p>{action && <button className="wave-primary" onClick={onAction}>{action}</button>}</div>;
}
