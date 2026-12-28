import { useState } from "react";
import { ChevronDown, ChevronUp, Heart, ListMusic, MicVocal, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume2, VolumeX, X } from "lucide-react";
import { Dialog } from "./Dialogs";
import { useLibrary } from "./LibraryProvider";
import { usePlayer } from "./PlayerProvider";
import { useUI } from "./UIProvider";
import { time } from "./types";
import { LyricsPanel, useTrackLyrics } from "./PlayerLyrics";

function PlaybackControls() {
  const p = usePlayer();
  return <div className="play-controls">
    <button className={p.shuffle ? "is-on" : ""} aria-label="Aleatório" aria-pressed={p.shuffle} onClick={() => p.setShuffle(!p.shuffle)}><Shuffle size={18} /></button>
    <button aria-label="Anterior" onClick={p.previous}><SkipBack size={21} fill="currentColor" /></button>
    <button className="big-play" aria-label={p.playing ? "Pausar" : "Reproduzir"} onClick={p.toggle}>{p.playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}</button>
    <button aria-label="Próxima" onClick={p.next}><SkipForward size={21} fill="currentColor" /></button>
    <button className={p.repeat !== "off" ? "is-on" : ""} aria-label={`Repetição: ${p.repeat}`} onClick={p.cycleRepeat}>{p.repeat === "one" ? <Repeat1 size={18} /> : <Repeat size={18} />}</button>
  </div>;
}
function Progress() {
  const p = usePlayer();
  return <div className="progress"><span>{time(p.position)}</span><input type="range" min="0" max={p.duration || 1} step=".1" value={Math.min(p.position, p.duration || 1)} onChange={e => p.seek(Number(e.target.value))} aria-label="Posição da música" /><span>{time(p.duration)}</span></div>;
}
function Volume() {
  const p = usePlayer();
  return <div className="volume"><button aria-label={p.volume ? "Silenciar" : "Ativar som"} onClick={() => p.setVolume(p.volume ? .75 : 0)}>{p.volume ? <Volume2 size={18} /> : <VolumeX size={18} />}</button>
    <input type="range" min="0" max="1" step=".01" value={p.volume} onChange={e => p.setVolume(Number(e.target.value))} aria-label="Volume" /></div>;
}
function Favorite() {
  const { library, update } = useLibrary(); const { current } = usePlayer();
  if (!current) return null;
  const on = library.favorites.includes(current.id);
  return <button className={`round-icon ${on ? "is-on" : ""}`} aria-label={on ? "Remover dos favoritos" : "Favoritar"} onClick={() => update(old => ({
    ...old, favorites: on ? old.favorites.filter(id => id !== current.id) : [...old.favorites, current.id],
  }))}><Heart size={19} fill={on ? "currentColor" : "none"} /></button>;
}
function QueueList() {
  const p = usePlayer();
  return p.queue.length ? <div className="queue-list">{p.queue.map((id, i) => {
    const t = p.getTrack(id);
    return t && <div key={`${id}-${i}`} className={id === p.current?.id ? "queue-current" : ""}>
      <button onClick={() => p.play(id, p.queue)}>{t.title}<small>{t.artist}</small></button>
      <button aria-label="Remover da fila" onClick={() => p.removeQueue(i)}><X size={16} /></button>
    </div>;
  })}</div> : <p className="muted">A fila está vazia. Adicione músicas pelo menu de ações de uma faixa.</p>;
}
export function QueueDialog({ close }: { close: () => void }) {
  return <Dialog title="Fila de reprodução" onClose={close}><QueueList /></Dialog>;
}
export function PlayerBar() {
  const p = usePlayer(); const ui = useUI();
  const lyrics = useTrackLyrics(p.current);
  const [showLyrics, setShowLyrics] = useState(false);
  return <>
    <div className="player-bar liquid-glass">
      <div className="now-playing">
        {p.current ? <button className="now-open" onClick={() => p.setExpanded(true)} aria-label="Expandir player"><img src={p.current.cover} alt="" /><span><strong>{p.current.title}</strong><small>{p.current.artist}</small></span></button> :
          <button className="now-open" onClick={ui.importFiles}><span className="empty-cover"><ListMusic size={23} /></span><span><strong>Nada tocando</strong><small>Importar músicas</small></span></button>}
        <Favorite />
      </div>
      <div className="player-center"><PlaybackControls /><Progress /></div>
      <div className="player-right"><Volume /><button className="round-icon expand-button" disabled={!p.current} aria-label="Expandir player" onClick={() => p.setExpanded(true)}><ChevronUp size={20} /></button></div>
    </div>
    {p.expanded && <Dialog title="Player imersivo" wide onClose={() => p.setExpanded(false)}>
      {p.current && <><div className="expanded-ambient" aria-hidden="true" style={{ backgroundImage: `url(${p.current.cover})` }} />
      <div className="expanded-player">
        <img className="expanded-cover" src={p.current.cover} alt="Capa do álbum" />
        <div className="expanded-info"><span className="eyebrow">{p.current.album}</span><h2>{p.current.title}</h2><p>{p.current.artist}</p>
          <Progress /><PlaybackControls /><div className="expanded-extras"><Volume /><Favorite /></div>
          <h3><ListMusic size={18} /> Fila de reprodução</h3>
          <QueueList />
          <button className="aura-pill lyrics-toggle" aria-expanded={showLyrics} onClick={() => setShowLyrics(!showLyrics)}><MicVocal size={15} /> Letras</button>
          {showLyrics && <section className="lyrics-panel"><LyricsPanel position={p.position} lyrics={p.current.preview && lyrics.data ?
            { ...lyrics, data: { ...lyrics.data, syncedLyrics: null, plainLyrics: lyrics.data.plainLyrics || lyrics.data.syncedLyrics?.replace(/\[[\d:.]+\]/g, "") || null } } : lyrics} /></section>}
        </div>
      </div></>}
      {!p.current && <><p className="muted">Selecione uma música para abrir o player.</p>
        <button className="wave-primary" onClick={() => { p.setExpanded(false); ui.importFiles(); }}>Importar músicas</button><QueueList /></>}
      <button className="wave-secondary" onClick={() => p.setExpanded(false)}><ChevronDown size={16} /> Recolher</button>
    </Dialog>}
  </>;
}
