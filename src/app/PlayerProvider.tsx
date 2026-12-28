import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useLibrary } from "./LibraryProvider";
import { localAudio, type AudioSource } from "./storage";
import type { Track } from "./types";
import { resolveExternalAudio } from "../services/externalAudio";

type RepeatMode = "off" | "all" | "one";
type Player = {
  current: Track | undefined; playing: boolean; position: number; duration: number; volume: number;
  shuffle: boolean; repeat: RepeatMode; queue: string[]; expanded: boolean;
  play: (id: string, queue?: string[]) => void; playExternal: (track: Track) => void; getTrack: (id: string) => Track | undefined; toggle: () => void; next: () => void; previous: () => void;
  seek: (n: number) => void; setVolume: (n: number) => void; setShuffle: (v: boolean) => void;
  cycleRepeat: () => void; enqueue: (id: string) => void; removeQueue: (index: number) => void;
  setExpanded: (v: boolean) => void;
};
const Context = createContext<Player | null>(null);
export function usePlayer() {
  const value = useContext(Context);
  if (!value) throw new Error("PlayerProvider missing");
  return value;
}
export function PlayerProvider({ children, source }: { children: ReactNode; source?: AudioSource }) {
  const { library, update, notify } = useLibrary();
  const element = useRef<HTMLAudioElement>(null);
  const objectUrl = useRef("");
  const request = useRef(0);
  const [currentId, setCurrentId] = useState("");
  const [queue, setQueue] = useState<string[]>([]);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(.75);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>("off");
  const [expanded, setExpanded] = useState(false);
  const external = useRef(new Map<string, Track>());
  const getTrack = (id: string) => library.tracks.find(t => t.id === id) ?? external.current.get(id);
  const current = getTrack(currentId);
  useEffect(() => { if (element.current) element.current.volume = volume; }, [volume]);
  useEffect(() => () => { request.current++; if (objectUrl.current) URL.revokeObjectURL(objectUrl.current); }, []);
  async function play(id: string, list?: string[]) {
    const ticket = ++request.current;
    const el = element.current;
    if (!el) return;
    try {
      if (id.startsWith("deezer:")) {
        // Para o áudio anterior antes de buscar o novo endereço.
        el.pause(); el.removeAttribute("src"); el.load(); releaseObjectUrl();
        setCurrentId(id); setPosition(0); setDuration(0);
        if (list) setQueue(list);
        const source = await resolveExternalAudio(id.slice(7));
        if (ticket !== request.current) return;
        const known = external.current.get(id);
        if (known) external.current.set(id, { ...known, preview: source.preview });
        el.src = source.url;
        await el.play();
        return;
      }
      const blob = await localAudio.getAudio(id).catch(() => {
        if (!source) throw new Error("Áudio indisponível.");
        return source.getAudio(id);
      });
      if (ticket !== request.current) return;
      const url = URL.createObjectURL(blob);
      const previous = objectUrl.current;
      el.src = url;
      objectUrl.current = url;
      if (previous) URL.revokeObjectURL(previous);
      setCurrentId(id); setPosition(0); setDuration(0);
      if (list) setQueue(list);
      await el.play();
    } catch (error) {
      if (ticket !== request.current) return;
      setPlaying(false);
      notify(error instanceof DOMException && error.name === "NotAllowedError" ? "Toque em reproduzir para iniciar." :
        id.startsWith("deezer:") ? "Prévia indisponível para esta faixa." : "Não foi possível reproduzir este arquivo de áudio.");
    }
  }
  function releaseObjectUrl() {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = "";
  }
  function toggle() {
    const el = element.current;
    if (!el || !currentId) { notify("Escolha uma música da biblioteca para reproduzir."); return; }
    if (el.paused) void el.play().catch(() => notify("Não foi possível retomar a reprodução."));
    else el.pause();
  }
  function step(direction: number, ended = false) {
    if (!currentId || !queue.length) return;
    const index = queue.indexOf(currentId);
    if (ended && repeat === "one") { if (element.current) { element.current.currentTime = 0; void element.current.play().catch(() => notify("Falha na reprodução.")); } return; }
    if (ended && index === queue.length - 1 && repeat === "off") { setPlaying(false); return; }
    const choices = queue.filter(id => id !== currentId);
    const next = shuffle && choices.length ? choices[Math.floor(Math.random() * choices.length)] :
      queue[(index + direction + queue.length) % queue.length];
    if (next) void play(next);
  }
  function seek(n: number) {
    if (element.current && duration) { element.current.currentTime = Math.min(duration, Math.max(0, n)); setPosition(element.current.currentTime); }
  }
  const value: Player = {
    current, playing, position, duration, volume, shuffle, repeat, queue, expanded, getTrack,
    playExternal: track => { external.current.set(track.id, track); void play(track.id, queue.includes(track.id) ? queue : [track.id]); },
    play: (id, list) => { void play(id, list ?? (queue.includes(id) ? queue : [id])); },
    toggle, next: () => step(1), previous: () => { if (position > 3) seek(0); else step(-1); },
    seek, setVolume, setShuffle, cycleRepeat: () => setRepeat(old => old === "off" ? "all" : old === "all" ? "one" : "off"),
    enqueue: id => { setQueue(old => [...old, id]); notify("Música adicionada à fila."); },
    removeQueue: index => setQueue(old => old.filter((_, i) => i !== index)),
    setExpanded,
  };
  return <Context.Provider value={value}>
    <audio ref={element} preload="metadata"
      onPlay={() => {
        setPlaying(true);
        if (currentId) update(old => ({ ...old, history: [currentId, ...old.history.filter(id => id !== currentId)].slice(0, 100) }));
      }}
      onPause={() => setPlaying(false)}
      onTimeUpdate={() => setPosition(element.current?.currentTime || 0)}
      onLoadedMetadata={() => {
        const d = element.current?.duration || 0;
        if (!Number.isFinite(d)) return;
        setDuration(d);
        if (currentId && d) update(old => ({ ...old, tracks: old.tracks.map(t => t.id === currentId ? { ...t, duration: d } : t) }));
      }}
      onEnded={() => step(1, true)}
      onError={() => { if (element.current?.getAttribute("src")) { setPlaying(false); notify(objectUrl.current ? "Formato de áudio não suportado pelo navegador." : "Não foi possível carregar o áudio."); } }}
    />
    {children}
  </Context.Provider>;
}
