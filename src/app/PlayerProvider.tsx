import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useLibrary } from "./LibraryProvider";
import { localAudio, type AudioSource } from "./storage";
import type { Track } from "./types";
import { resolveExternalAudio } from "../services/externalAudio";
import { describeYouTubeError, extractYouTubeId, loadYouTubeAPI, searchYouTubeTracks, type YouTubeCandidate, type YTPlayerInstance } from "../services/youtubePlayer";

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
  const ytContainer = useRef<HTMLDivElement>(null);
  const ytPlayer = useRef<YTPlayerInstance | null>(null);
  const ytActive = useRef(false);
  const ytCandidates = useRef<YouTubeCandidate[]>([]);
  const ytCandidateIndex = useRef(0);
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
  const stepRef = useRef<(direction: number, ended?: boolean) => void>(() => {});
  const volumeRef = useRef(volume);
  volumeRef.current = volume;
  const getTrack = (id: string) => library.tracks.find(t => t.id === id) ?? external.current.get(id);
  const current = getTrack(currentId);
  useEffect(() => {
    if (element.current) element.current.volume = volume;
    if (ytPlayer.current) {
      try { ytPlayer.current.setVolume(Math.round(volume * 100)); } catch { /* not ready */ }
    }
  }, [volume]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!ytActive.current || !ytPlayer.current) return;
      try {
        const t = ytPlayer.current.getCurrentTime?.() || 0;
        const d = ytPlayer.current.getDuration?.() || 0;
        setPosition(t);
        if (Number.isFinite(d) && d > 0) setDuration(d);
      } catch { /* player not ready */ }
    }, 300);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => () => {
    request.current++;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    try { ytPlayer.current?.destroy(); } catch { /* ignore */ }
  }, []);

  async function ensureYouTube(videoId: string, ticket: number) {
    const YT = await loadYouTubeAPI();
    if (ticket !== request.current || !ytContainer.current) return null;
    if (ytPlayer.current) {
      ytPlayer.current.loadVideoById(videoId);
      ytPlayer.current.setVolume(Math.round(volumeRef.current * 100));
      return ytPlayer.current;
    }
    return new Promise<YTPlayerInstance>(resolve => {
      const instance = new YT.Player(ytContainer.current!, {
        width: "200",
        height: "112",
        videoId,
        playerVars: { autoplay: 1, controls: 0, modestbranding: 1, rel: 0, playsinline: 1, origin: window.location.origin },
        events: {
          onReady: e => {
            e.target.setVolume(Math.round(volumeRef.current * 100));
            e.target.playVideo();
            resolve(e.target);
          },
          onStateChange: e => {
            if (!ytActive.current) return;
            if (e.data === YT.PlayerState.PLAYING) setPlaying(true);
            else if (e.data === YT.PlayerState.PAUSED) setPlaying(false);
            else if (e.data === YT.PlayerState.ENDED) stepRef.current(1, true);
          },
          onError: e => {
            if (!ytActive.current) return;
            const code = e?.data ?? -1;
            const detail = describeYouTubeError(code);
            console.warn("[Wave Player] YouTube onError:", code, detail, ytCandidates.current[ytCandidateIndex.current]);
            // Se o vídeo bloquear embed (101/150), não existir (100) ou falhar no HTML5 (5), tenta o próximo candidato.
            if ([5, 100, 101, 150].includes(code) && ytCandidateIndex.current + 1 < ytCandidates.current.length) {
              ytCandidateIndex.current += 1;
              const nextCandidate = ytCandidates.current[ytCandidateIndex.current];
              console.info("[Wave Player] Tentando próximo vídeo do YouTube:", nextCandidate.videoId, nextCandidate.title);
              try {
                ytPlayer.current?.loadVideoById(nextCandidate.videoId);
                return;
              } catch { /* fall through to error */ }
            }
            setPlaying(false);
            notify(`Áudio indisponível para esta faixa (${code === 101 || code === 150 ? "embed bloqueado" : `YT ${code}`}).`);
          },
        },
      });
      ytPlayer.current = instance;
    });
  }

  function stopYouTube() {
    ytActive.current = false;
    try { ytPlayer.current?.pauseVideo(); } catch { /* ignore */ }
  }

  async function play(id: string, list?: string[]) {
    const ticket = ++request.current;
    const el = element.current;
    if (!el) return;
    try {
      if (id.startsWith("youtube:")) {
        el.pause(); el.removeAttribute("src"); el.load(); releaseObjectUrl();
        const videoId = extractYouTubeId(id.slice(8));
        if (!videoId) throw new Error("ID do YouTube inválido.");
        ytCandidates.current = [{ videoId, title: "", channelTitle: "" }];
        ytCandidateIndex.current = 0;
        ytActive.current = true;
        setCurrentId(id); setPosition(0); setDuration(0); setPlaying(true);
        if (list) setQueue(list);
        update(old => ({ ...old, history: [id, ...old.history.filter(x => x !== id)].slice(0, 100) }));
        await ensureYouTube(videoId, ticket);
        return;
      }
      stopYouTube();
      if (id.startsWith("deezer:")) {
        // Para o áudio anterior antes de buscar o novo endereço.
        el.pause(); el.removeAttribute("src"); el.load(); releaseObjectUrl();
        setCurrentId(id); setPosition(0); setDuration(0);
        if (list) setQueue(list);
        const known = external.current.get(id);
        try {
          const source = await resolveExternalAudio(id.slice(7));
          if (ticket !== request.current) return;
          if (known) external.current.set(id, { ...known, preview: false });
          el.src = source.url;
          await el.play();
          return;
        } catch {
          if (ticket !== request.current) return;
          // Sem EXTERNAL_AUDIO_API_URL, tenta reproduzir a faixa completa via YouTube IFrame oficial se houver youtube_id conhecido.
          let videoId = known?.youtubeId || extractYouTubeId(known?.id?.startsWith("youtube:") ? known.id.slice(8) : "");
          if (!videoId && known?.title) {
            const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
            const targetTitle = norm(known.title);
            const targetArtist = norm(known.artist);
            const match = await fetch("/api/tracks")
              .then(r => r.ok ? r.json() : [])
              .then((rows: Array<{ source_type?: string; youtube_id?: string; title?: string; artist?: string }>) =>
                Array.isArray(rows) ? rows.find(r =>
                  r.source_type === "youtube" && r.youtube_id &&
                  norm(r.title || "") === targetTitle &&
                  (!targetArtist || norm(r.artist || "") === targetArtist)
                ) : undefined
              )
              .catch(() => undefined);
            videoId = extractYouTubeId(match?.youtube_id);
          }
          if (ticket !== request.current) return;
          if (videoId) {
            ytCandidates.current = [{ videoId, title: known?.title || "", channelTitle: known?.artist || "" }];
            ytCandidateIndex.current = 0;
            ytActive.current = true;
            setPlaying(true);
            update(old => ({ ...old, history: [id, ...old.history.filter(x => x !== id)].slice(0, 100) }));
            await ensureYouTube(videoId, ticket);
            return;
          }
          if (known?.title) {
            const searchQuery = `${known.title} ${known.artist}`.trim();
            const result = await searchYouTubeTracks(searchQuery);
            if (ticket !== request.current) return;
            if (result.items.length > 0) {
              ytCandidates.current = result.items;
              ytCandidateIndex.current = 0;
              ytActive.current = true;
              setPlaying(true);
              update(old => ({ ...old, history: [id, ...old.history.filter(x => x !== id)].slice(0, 100) }));
              await ensureYouTube(result.items[0].videoId, ticket);
              return;
            }
            console.warn("[Wave Player] /api/youtube-search sem áudio:", result.reason, result.error, result.detail);
            if (result.reason === "missing_api_key") {
              throw new Error("Configure YOUTUBE_API_KEY na Vercel/.env para tocar faixas completas.");
            }
            if (result.reason === "quota_exceeded") {
              throw new Error("Cota da YouTube API excedida. Tente mais tarde.");
            }
          }
          throw new Error("Áudio indisponível para esta faixa.");
        }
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
      console.warn("[Wave Player] Falha ao reproduzir:", id, error);
      const customMsg = error instanceof Error && error.message && !/^(TypeError|Failed to fetch)/i.test(error.message)
        ? error.message
        : "";
      notify(error instanceof DOMException && error.name === "NotAllowedError" ? "Toque em reproduzir para iniciar." :
        id.startsWith("youtube:") ? "Áudio indisponível para esta faixa no YouTube." :
        id.startsWith("deezer:") ? (customMsg || "Áudio indisponível para esta faixa.") : "Não foi possível reproduzir este arquivo de áudio.");
    }
  }
  function releaseObjectUrl() {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = "";
  }
  function toggle() {
    if (ytActive.current && ytPlayer.current) {
      const state = ytPlayer.current.getPlayerState?.();
      if (state === 1) ytPlayer.current.pauseVideo();
      else ytPlayer.current.playVideo();
      return;
    }
    const el = element.current;
    if (!el || !currentId) { notify("Escolha uma música da biblioteca para reproduzir."); return; }
    if (el.paused) void el.play().catch(() => notify("Não foi possível retomar a reprodução."));
    else el.pause();
  }
  function step(direction: number, ended = false) {
    if (!currentId || !queue.length) return;
    const index = queue.indexOf(currentId);
    if (ended && repeat === "one") {
      if (ytActive.current && ytPlayer.current) { ytPlayer.current.seekTo(0, true); ytPlayer.current.playVideo(); return; }
      if (element.current) { element.current.currentTime = 0; void element.current.play().catch(() => notify("Falha na reprodução.")); }
      return;
    }
    if (ended && index === queue.length - 1 && repeat === "off") { setPlaying(false); return; }
    const choices = queue.filter(id => id !== currentId);
    const next = shuffle && choices.length ? choices[Math.floor(Math.random() * choices.length)] :
      queue[(index + direction + queue.length) % queue.length];
    if (next) void play(next);
  }
  stepRef.current = step;
  function seek(n: number) {
    const clamped = Math.max(0, duration ? Math.min(duration, n) : n);
    if (ytActive.current && ytPlayer.current) {
      ytPlayer.current.seekTo(clamped, true);
      setPosition(clamped);
      return;
    }
    if (element.current && duration) { element.current.currentTime = clamped; setPosition(element.current.currentTime); }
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
    <div ref={ytContainer} className="yt-player-host" aria-hidden="true" />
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
