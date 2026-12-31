import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, ChevronUp, Download, Heart, ListMusic, Loader2, MicVocal, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward, Volume2, VolumeX, X } from "lucide-react";
import { Dialog } from "./Dialogs";
import { useLibrary } from "./LibraryProvider";
import { usePlayer } from "./PlayerProvider";
import { useUI } from "./UIProvider";
import { useAuth } from "@/auth/AuthProvider";
import { downloadTrackOffline, isDownloaded, removeDownload } from "@/lib/downloads";
import { loadSettings } from "./settings";
import { time } from "./types";
import { LyricsPanel, useTrackLyrics } from "./PlayerLyrics";

function EqualizerBars({ playing }: { playing: boolean }) {
  const [low, setLow] = useState(() => loadSettings().lowGraphics);
  useEffect(() => {
    const sync = () => setLow(loadSettings().lowGraphics);
    window.addEventListener("wave-settings-updated", sync);
    return () => window.removeEventListener("wave-settings-updated", sync);
  }, []);
  return (
    <span className={`eq-bars ${playing && !low ? "is-playing" : ""}`} aria-hidden="true">
      <i /><i /><i /><i /><i />
    </span>
  );
}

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
  const prev = useRef(0.75);
  const toggleMute = () => {
    if (p.volume > 0) { prev.current = p.volume; p.setVolume(0); }
    else { p.setVolume(prev.current > 0 ? prev.current : 0.75); }
  };
  return <div className="volume"><button aria-label={p.volume ? "Silenciar" : "Ativar som"} onClick={toggleMute}>{p.volume ? <Volume2 size={18} /> : <VolumeX size={18} />}</button>
    <input type="range" min="0" max="1" step=".01" value={p.volume} onChange={e => { const v = Number(e.target.value); if (v > 0) prev.current = v; p.setVolume(v); }} aria-label="Volume" /></div>;
}
function DownloadCurrent() {
  const { notify } = useLibrary();
  const { current } = usePlayer();
  const { user } = useAuth();
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  useEffect(() => {
    if (!current) { setState("idle"); return; }
    const sync = () => setState(isDownloaded(user?.id, current.id) ? "done" : "idle");
    sync();
    window.addEventListener("wave-downloads-updated", sync);
    return () => window.removeEventListener("wave-downloads-updated", sync);
  }, [current?.id, user?.id]);
  if (!current) return null;
  const handle = async () => {
    if (state === "loading") return;
    if (state === "done") {
      await removeDownload(user?.id, current.id);
      setState("idle");
      notify("Download removido.");
      return;
    }
    setState("loading");
    const res = await downloadTrackOffline(user?.id, current);
    if (res.ok) {
      setState("done");
      notify(`"${current.title}" salva para ouvir offline.`);
    } else {
      setState("error");
      notify(res.reason || "Download indisponível para esta faixa.");
      window.setTimeout(() => setState(isDownloaded(user?.id, current.id) ? "done" : "idle"), 2000);
    }
  };
  const label = state === "done" ? "Remover download offline" : state === "loading" ? "Baixando…" : "Baixar offline";
  return (
    <button
      type="button"
      className={`round-icon ${state === "done" ? "is-on" : ""}`}
      aria-label={label}
      title={label}
      disabled={state === "loading"}
      onClick={() => void handle()}
    >
      {state === "loading" ? <Loader2 size={17} className="animate-spin" /> : state === "done" ? <Check size={17} /> : <Download size={17} />}
    </button>
  );
}
function Favorite() {
  const { library, update } = useLibrary(); const { current } = usePlayer();
  if (!current) return null;
  const on = library.favorites.includes(current.id);
  return <button className={`round-icon ${on ? "is-on" : ""}`} aria-label={on ? "Remover dos favoritos" : "Favoritar"} onClick={() => update(old => ({
    ...old,
    tracks: on || old.tracks.some(t => t.id === current.id) ? old.tracks : [current, ...old.tracks],
    favorites: on ? old.favorites.filter(id => id !== current.id) : [...old.favorites, current.id],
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
  const lyrics = useTrackLyrics(p.current, p.duration);
  const [panelTab, setPanelTab] = useState<"queue" | "lyrics">("lyrics");
  const openLyrics = () => { setPanelTab("lyrics"); p.setExpanded(true); };
  return <>
    <div className="player-bar liquid-glass">
      <div className="now-playing">
        {p.current ? <button className="now-open" onClick={() => p.setExpanded(true)} aria-label="Expandir player"><img src={p.current.cover} alt="" /><span><strong>{p.current.title}</strong><small>{p.current.artist}</small></span></button> :
          <button className="now-open" onClick={ui.importFiles}><span className="empty-cover"><ListMusic size={23} /></span><span><strong>Nada tocando</strong><small>Importar músicas</small></span></button>}
        <Favorite />
        <DownloadCurrent />
      </div>
      <div className="player-center"><PlaybackControls /><Progress /></div>
      <div className="player-right">
        {p.current && <EqualizerBars playing={p.playing} />}
        <button className={`round-icon ${p.expanded && panelTab === "lyrics" ? "is-on" : ""}`} disabled={!p.current} aria-label="Letras sincronizadas" onClick={openLyrics}><MicVocal size={18} /></button>
        <Volume />
        <button className="round-icon expand-button" disabled={!p.current} aria-label="Expandir player" onClick={() => p.setExpanded(true)}><ChevronUp size={20} /></button>
      </div>
    </div>
    {p.expanded && <Dialog title="Player imersivo" wide onClose={() => p.setExpanded(false)}>
      {p.current && <><div className="expanded-ambient" aria-hidden="true" style={{ backgroundImage: `url(${p.current.cover})` }} />
      <div className="expanded-player">
        <div className="expanded-left">
          <img className="expanded-cover" src={p.current.cover} alt="Capa do álbum" />
          <div className="expanded-meta">
            <span className="eyebrow">{p.current.album}</span>
            <h2>{p.current.title}</h2>
            <p>{p.current.artist}</p>
          </div>
          <Progress /><PlaybackControls />
          <div className="expanded-extras"><Volume /><div style={{ display: "flex", gap: 4 }}><Favorite /><DownloadCurrent /></div></div>
        </div>
        <div className="expanded-info">
          <div className="tabs expanded-tabs" role="tablist" aria-label="Painel do player">
            <button role="tab" aria-selected={panelTab === "lyrics"} className={panelTab === "lyrics" ? "active" : ""} onClick={() => setPanelTab("lyrics")}><MicVocal size={14} /> Letras</button>
            <button role="tab" aria-selected={panelTab === "queue"} className={panelTab === "queue" ? "active" : ""} onClick={() => setPanelTab("queue")}><ListMusic size={14} /> Fila ({p.queue.length})</button>
          </div>
          {panelTab === "lyrics" ? (
            <section className="lyrics-panel">
              <LyricsPanel
                position={p.position}
                trackId={p.current.id}
                onSeek={p.seek}
                lyrics={p.current.preview && lyrics.data ?
                  { ...lyrics, data: { ...lyrics.data, syncedLyrics: null, plainLyrics: lyrics.data.plainLyrics || lyrics.data.syncedLyrics?.replace(/\[[\d:.]+\]/g, "") || null } } : lyrics}
              />
            </section>
          ) : (
            <QueueList />
          )}
        </div>
      </div></>}
      {!p.current && <><p className="muted">Selecione uma música para abrir o player.</p>
        <button className="wave-primary" onClick={() => { p.setExpanded(false); ui.importFiles(); }}>Importar músicas</button><QueueList /></>}
      <button className="wave-secondary" onClick={() => p.setExpanded(false)}><ChevronDown size={16} /> Recolher</button>
    </Dialog>}
  </>;
}
