import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useLibrary } from "./LibraryProvider";
import { localAudio, type AudioSource } from "./storage";
import type { Track } from "./types";
import { resolveExternalAudio } from "../services/externalAudio";
import { describeYouTubeError, extractYouTubeId, loadYouTubeAPI, searchYouTubeTracks, type YouTubeCandidate, type YTPlayerInstance } from "../services/youtubePlayer";
import { loadSettings, type WaveSettings } from "./settings";
import { useAuth } from "@/auth/AuthProvider";
import { scopedKey } from "@/lib/userScope";
import { recordTasteSignal } from "@/lib/tasteProfile";

const YT_CACHE_TTL = 24 * 60 * 60 * 1000;

type YtCacheEntry = {
  videoId: string;
  candidateVideoIds: string[];
  source: "youtube";
  duration: number;
  resolvedAt: number;
};

function readYtCache(userId?: string): Record<string, YtCacheEntry> {
  try {
    const raw = localStorage.getItem(scopedKey(userId, "yt_cache_v2"));
    return raw ? (JSON.parse(raw) as Record<string, YtCacheEntry>) : {};
  } catch { return {}; }
}

function saveYtCache(userId: string | undefined, trackId: string, entry: YtCacheEntry) {
  try {
    const cache = readYtCache(userId);
    cache[trackId] = entry;
    const keys = Object.keys(cache);
    if (keys.length > 150) {
      keys.sort((a, b) => (cache[a]?.resolvedAt || 0) - (cache[b]?.resolvedAt || 0))
        .slice(0, keys.length - 150)
        .forEach(k => delete cache[k]);
    }
    localStorage.setItem(scopedKey(userId, "yt_cache_v2"), JSON.stringify(cache));
  } catch { /* armazenamento indisponível */ }
}

function cleanTrackQuery(title: string, artist: string): string {
  const cleanTitle = title
    .replace(/\s*[\(\[][^\)\]]*(official|oficial|music video|lyric|lyrics|audio|clipe|hd|4k|visualizer|remaster)[^\)\]]*[\)\]]/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  const cleanArtist = artist.replace(/\s*-\s*topic$/i, "").trim();
  return `${cleanTitle || title} ${cleanArtist}`.trim();
}

type SavedPlayerState = {
  currentId: string;
  currentTrack?: Track;
  position: number;
  duration: number;
  queue: string[];
  history: string[];
  volume: number;
  shuffle: boolean;
  repeat: RepeatMode;
  wasPlaying: boolean;
};

function readSavedPlayerState(userId?: string): SavedPlayerState | null {
  try {
    const raw = localStorage.getItem(scopedKey(userId, "player_state"));
    if (!raw) return null;
    return JSON.parse(raw) as SavedPlayerState;
  } catch { return null; }
}

type RepeatMode = "off" | "all" | "one";
type Player = {
  current: Track | undefined; playing: boolean; position: number; duration: number; volume: number;
  shuffle: boolean; repeat: RepeatMode; queue: string[]; expanded: boolean;
  play: (id: string, queue?: string[]) => void; playExternal: (track: Track) => void;
  playNext: (track: Track) => void; enqueueTrack: (track: Track) => void;
  getTrack: (id: string) => Track | undefined; toggle: () => void; next: () => void; previous: () => void;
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
  const userId = useAuth().user?.id;
  const element = useRef<HTMLAudioElement>(null);
  const ytContainer = useRef<HTMLDivElement>(null);
  const ytPlayer = useRef<YTPlayerInstance | null>(null);
  const ytActive = useRef(false);
  const ytCandidates = useRef<YouTubeCandidate[]>([]);
  const ytCandidateIndex = useRef(0);
  const ytFreshRetried = useRef(false);
  const userPaused = useRef(false);
  const objectUrl = useRef("");
  const request = useRef(0);
  const restored = useRef<SavedPlayerState | null>(null);
  if (restored.current === null) restored.current = readSavedPlayerState(userId);
  const [currentId, setCurrentId] = useState(() => restored.current?.currentId || "");
  const [queue, setQueue] = useState<string[]>(() => Array.isArray(restored.current?.queue) ? restored.current!.queue : []);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(() => Number(restored.current?.position) || 0);
  const [duration, setDuration] = useState(() => Number(restored.current?.duration) || 0);
  const [volume, setVolume] = useState(() => {
    const v = Number(restored.current?.volume);
    return Number.isFinite(v) && v >= 0 && v <= 1 ? v : 0.75;
  });
  const [shuffle, setShuffle] = useState(() => Boolean(restored.current?.shuffle));
  const [repeat, setRepeat] = useState<RepeatMode>(() =>
    restored.current?.repeat === "all" || restored.current?.repeat === "one" ? restored.current.repeat : "off"
  );
  const [expanded, setExpanded] = useState(false);
  const external = useRef(new Map<string, Track>());
  const playHistory = useRef<string[]>(Array.isArray(restored.current?.history) ? restored.current!.history : []);
  const autoplaySeed = useRef<{ artist: string; genre?: string; title: string } | null>(null);
  const settingsRef = useRef<WaveSettings>(loadSettings(userId));
  const pendingResumeSeek = useRef<number>(Number(restored.current?.position) || 0);
  const restoredNotified = useRef(false);
  if (restored.current?.currentTrack && !external.current.has(restored.current.currentTrack.id)) {
    external.current.set(restored.current.currentTrack.id, restored.current.currentTrack);
  }
  const fetchingNext = useRef(false);
  const stepRef = useRef<(direction: number, ended?: boolean) => void>(() => {});
  const toggleRef = useRef<() => void>(() => {});
  const playActionRef = useRef<() => void>(() => {});
  const pauseActionRef = useRef<() => void>(() => {});
  const prevRef = useRef<() => void>(() => {});
  const seekRef = useRef<(n: number) => void>(() => {});
  const volumeRef = useRef(volume);
  volumeRef.current = volume;
  const getTrack = (id: string) => library.tracks.find(t => t.id === id) ?? external.current.get(id);
  const current = getTrack(currentId);
  useEffect(() => {
    const syncSettings = () => { settingsRef.current = loadSettings(userId); };
    window.addEventListener("wave-settings-updated", syncSettings);
    return () => window.removeEventListener("wave-settings-updated", syncSettings);
  }, [userId]);
  useEffect(() => {
    if (restored.current?.wasPlaying && restored.current.currentId && !restoredNotified.current) {
      restoredNotified.current = true;
      notify("Player restaurado. Toque em reproduzir para continuar.");
    }
  }, []);
  useEffect(() => {
    const save = () => {
      try {
        const snapshot: SavedPlayerState = {
          currentId,
          currentTrack: currentId ? getTrack(currentId) : undefined,
          position,
          duration,
          queue,
          history: playHistory.current.slice(-50),
          volume,
          shuffle,
          repeat,
          wasPlaying: playing,
        };
        localStorage.setItem(scopedKey(userId, "player_state"), JSON.stringify(snapshot));
      } catch { /* armazenamento indisponível */ }
    };
    const timer = window.setTimeout(save, 400);
    return () => window.clearTimeout(timer);
  }, [currentId, position, duration, queue, volume, shuffle, repeat, playing]);
  useEffect(() => {
    // Crossfade volume ramp during final seconds of a track (opt-in in Settings)
    const { crossfadeEnabled, crossfadeSeconds } = settingsRef.current;
    let effective = volume;
    if (crossfadeEnabled && playing && duration > crossfadeSeconds * 2) {
      const remaining = duration - position;
      if (remaining > 0 && remaining <= crossfadeSeconds) {
        effective = volume * Math.max(0.05, remaining / crossfadeSeconds);
      } else if (position >= 0 && position < Math.min(crossfadeSeconds, 2.5)) {
        effective = volume * Math.max(0.15, position / Math.min(crossfadeSeconds, 2.5));
      }
    }
    if (element.current) element.current.volume = effective;
    if (ytPlayer.current) {
      try { ytPlayer.current.setVolume(Math.round(effective * 100)); } catch { /* not ready */ }
    }
  }, [volume, position, duration, playing]);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      if (!ytActive.current || !ytPlayer.current) return;
      try {
        const t = ytPlayer.current.getCurrentTime?.();
        const d = ytPlayer.current.getDuration?.();
        if (Number.isFinite(t)) setPosition(t);
        if (Number.isFinite(d) && d > 0) setDuration(d);
      } catch { /* player not ready */ }
    }, 180);
    return () => window.clearInterval(timer);
  }, [playing]);
  useEffect(() => {
    const syncVisibility = () => {
      if (ytActive.current && ytPlayer.current) {
        try {
          const t = ytPlayer.current.getCurrentTime?.() || 0;
          const d = ytPlayer.current.getDuration?.() || 0;
          setPosition(t);
          if (Number.isFinite(d) && d > 0) setDuration(d);
          // Se o navegador pausar o iframe ao minimizar/bloquear e o usuário não pausou, tenta retomar.
          if (document.visibilityState === "visible" && !userPaused.current && currentId) {
            const state = ytPlayer.current.getPlayerState?.();
            if (state === 2) ytPlayer.current.playVideo();
          }
        } catch { /* player not ready */ }
      } else if (document.visibilityState === "visible" && !userPaused.current && currentId && element.current?.paused && element.current.getAttribute("src")) {
        void element.current.play().catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", syncVisibility);
    return () => document.removeEventListener("visibilitychange", syncVisibility);
  }, [currentId]);

  // Media Session API for mobile lock-screen and system media controls
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;
    if (!current) {
      ms.metadata = null;
      ms.playbackState = "none";
      return;
    }
    try {
      const artwork = current.cover
        ? [
            { src: current.cover, sizes: "96x96", type: "image/jpeg" },
            { src: current.cover, sizes: "512x512", type: "image/jpeg" },
          ]
        : [];
      ms.metadata = new MediaMetadata({
        title: current.title,
        artist: current.artist,
        album: current.album || "Wave.",
        artwork,
      });
    } catch { /* unsupported metadata */ }
  }, [current?.id, current?.title, current?.artist, current?.album, current?.cover]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;
    ms.playbackState = current ? (playing ? "playing" : "paused") : "none";
  }, [playing, current?.id]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;
    if (typeof ms.setPositionState !== "function") return;
    if (current && Number.isFinite(duration) && duration > 0 && Number.isFinite(position) && position >= 0 && position <= duration) {
      try {
        ms.setPositionState({ duration, position, playbackRate: 1 });
      } catch { /* unsupported or invalid position state */ }
    }
  }, [current?.id, position, duration]);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;
    const bind = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
      try { ms.setActionHandler(action, handler); } catch { /* action unsupported */ }
    };
    bind("play", () => playActionRef.current());
    bind("pause", () => pauseActionRef.current());
    bind("previoustrack", () => prevRef.current());
    bind("nexttrack", () => stepRef.current(1));
    bind("seekto", details => {
      if (typeof details.seekTime === "number") seekRef.current(details.seekTime);
    });
    return () => {
      bind("play", null);
      bind("pause", null);
      bind("previoustrack", null);
      bind("nexttrack", null);
      bind("seekto", null);
    };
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
            try {
              const t = e.target.getCurrentTime?.();
              const d = e.target.getDuration?.();
              if (Number.isFinite(t)) setPosition(t);
              if (Number.isFinite(d) && d > 0) setDuration(d);
            } catch { /* ignore */ }
            if (e.data === YT.PlayerState.PLAYING) setPlaying(true);
            else if (e.data === YT.PlayerState.PAUSED) setPlaying(false);
            else if (e.data === YT.PlayerState.ENDED) stepRef.current(1, true);
          },
          onError: e => {
            if (!ytActive.current) return;
            const code = e?.data ?? -1;
            const detail = describeYouTubeError(code);
            console.warn("[Wave Player] YouTube onError:", code, detail, ytCandidates.current[ytCandidateIndex.current]);
            // Tenta automaticamente o próximo candidato salvo para códigos 2, 5, 100, 101 ou 150.
            if ([2, 5, 100, 101, 150].includes(code) && ytCandidateIndex.current + 1 < ytCandidates.current.length) {
              ytCandidateIndex.current += 1;
              const nextCandidate = ytCandidates.current[ytCandidateIndex.current];
              console.info("[Wave Player] Tentando próximo vídeo do YouTube:", nextCandidate.videoId, nextCandidate.title);
              try {
                ytPlayer.current?.loadVideoById(nextCandidate.videoId);
                return;
              } catch { /* fall through */ }
            }
            // Se todos os candidatos em cache falharem, faz uma nova busca limpa antes de exibir erro.
            if (!ytFreshRetried.current && currentId) {
              const seed = getTrack(currentId);
              if (seed?.title) {
                ytFreshRetried.current = true;
                const q = cleanTrackQuery(seed.title, seed.artist || "");
                void searchYouTubeTracks(q, undefined, seed.duration || 0).then(res => {
                  if (!ytActive.current) return;
                  const tried = new Set(ytCandidates.current.map(c => c.videoId));
                  const fresh = res.items.filter(item => !tried.has(item.videoId));
                  if (fresh.length > 0) {
                    ytCandidates.current = fresh;
                    ytCandidateIndex.current = 0;
                    saveYtCache(userId, currentId, {
                      videoId: fresh[0].videoId,
                      candidateVideoIds: fresh.map(x => x.videoId),
                      source: "youtube",
                      duration: fresh[0].duration || seed.duration || 0,
                      resolvedAt: Date.now(),
                    });
                    ytPlayer.current?.loadVideoById(fresh[0].videoId);
                    return;
                  }
                  setPlaying(false);
                  notify(res.reason === "missing_api_key"
                    ? "YOUTUBE_API_KEY não configurada na Vercel."
                    : res.reason === "quota_exceeded"
                    ? "Cota da YouTube API excedida. Tente mais tarde."
                    : `Áudio indisponível (${code === 101 || code === 150 ? "embed_blocked" : `YT ${code}`}).`);
                });
                return;
              }
            }
            setPlaying(false);
            notify(`Áudio indisponível para esta faixa (${code === 101 || code === 150 ? "embed_blocked" : `YT ${code}`}).`);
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
    userPaused.current = false;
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
          const cached = readYtCache(userId)[id];
          const freshCache = cached && (Date.now() - cached.resolvedAt) < YT_CACHE_TTL ? cached : null;
          let videoId = known?.youtubeId || freshCache?.videoId || extractYouTubeId(known?.id?.startsWith("youtube:") ? known.id.slice(8) : "");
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
            const fallbackIds = (freshCache?.candidateVideoIds || [videoId]).filter(Boolean);
            ytCandidates.current = [...new Set([videoId, ...fallbackIds])].map(vid => ({
              videoId: vid,
              title: known?.title || "",
              channelTitle: known?.artist || "",
            }));
            ytCandidateIndex.current = 0;
            ytFreshRetried.current = false;
            ytActive.current = true;
            setPlaying(true);
            update(old => ({ ...old, history: [id, ...old.history.filter(x => x !== id)].slice(0, 100) }));
            await ensureYouTube(videoId, ticket);
            return;
          }
          if (known?.title) {
            const searchQuery = cleanTrackQuery(known.title, known.artist || "");
            const result = await searchYouTubeTracks(searchQuery, undefined, known.duration || 0);
            if (ticket !== request.current) return;
            if (result.items.length > 0) {
              ytCandidates.current = result.items;
              ytCandidateIndex.current = 0;
              ytFreshRetried.current = true;
              saveYtCache(userId, id, {
                videoId: result.items[0].videoId,
                candidateVideoIds: result.items.map(i => i.videoId),
                source: "youtube",
                duration: result.items[0].duration || known.duration || 0,
                resolvedAt: Date.now(),
              });
              ytActive.current = true;
              setPlaying(true);
              update(old => ({ ...old, history: [id, ...old.history.filter(x => x !== id)].slice(0, 100) }));
              await ensureYouTube(result.items[0].videoId, ticket);
              return;
            }
            console.warn("[Wave Player] /api/youtube-search falhou:", result.reason, result.error, result.detail);
            if (result.reason === "missing_api_key") {
              throw new Error("YOUTUBE_API_KEY não configurada na Vercel.");
            }
            if (result.reason === "quota_exceeded") {
              throw new Error("Cota da YouTube API excedida. Tente mais tarde.");
            }
            if (result.reason === "network_error") {
              throw new Error("Erro de rede ao buscar áudio. Tente novamente.");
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
      if (state === 1) { userPaused.current = true; ytPlayer.current.pauseVideo(); }
      else { userPaused.current = false; ytPlayer.current.playVideo(); }
      return;
    }
    const el = element.current;
    if (!el || !currentId) { notify("Escolha uma música da biblioteca para reproduzir."); return; }
    if (!el.getAttribute("src")) {
      userPaused.current = false;
      const resumeAt = pendingResumeSeek.current;
      pendingResumeSeek.current = 0;
      void play(currentId, queue.length ? queue : [currentId]).then(() => {
        if (resumeAt > 2) seekRef.current(resumeAt);
      });
      return;
    }
    if (el.paused) { userPaused.current = false; void el.play().catch(() => notify("Não foi possível retomar a reprodução.")); }
    else { userPaused.current = true; el.pause(); }
  }
  function rememberPlayed(id: string) {
    if (!id) return;
    const last = playHistory.current[playHistory.current.length - 1];
    if (last !== id) {
      playHistory.current.push(id);
      if (playHistory.current.length > 50) playHistory.current.shift();
    }
  }

  async function autoplayRelated() {
    if (fetchingNext.current || !currentId) return;
    const currentTrack = getTrack(currentId);
    // Mantém a semente escolhida pelo usuário para não desviar de gênero/idioma após 2–3 músicas.
    const seed = autoplaySeed.current || (currentTrack ? { artist: currentTrack.artist, genre: currentTrack.genre, title: currentTrack.title } : null);
    if (!seed) return;
    fetchingNext.current = true;
    try {
      const seen = new Set([...playHistory.current.slice(-30), ...queue.slice(-30), currentId]);
      const localCandidate = library.tracks.find(t => !seen.has(t.id) && (t.artist !== seed.artist && seed.genre && t.genre === seed.genre))
        || library.tracks.find(t => !seen.has(t.id) && t.artist === seed.artist)
        || library.tracks.find(t => !seen.has(t.id));
      if (localCandidate) {
        setQueue(old => [...old, localCandidate.id]);
        rememberPlayed(currentId);
        void play(localCandidate.id);
        return;
      }
      // 1) Busca no catálogo musical (Deezer) ancorado no artista-semente e gênero para manter a vibe.
      const seedQuery = seed.artist || seed.title;
      if (seedQuery) {
        const dz = await fetch(`/api/catalog?type=search&category=track&q=${encodeURIComponent(seedQuery)}`)
          .then(r => r.ok ? r.json() : null).catch(() => null);
        const candidates = Array.isArray(dz?.tracks)
          ? dz.tracks.filter((t: { id: number; duration?: number; artist?: { name?: string } }) =>
              !seen.has(`deezer:${t.id}`) && (!t.duration || t.duration >= 60))
          : [];
        // Mistura músicas do artista-semente com feats/relacionados do mesmo nicho.
        const pool = candidates.length ? candidates : [];
        if (pool.length) {
          const match = pool[Math.floor(Math.random() * Math.min(pool.length, 8))];
          const nextTrack: Track = {
            id: `deezer:${match.id}`,
            title: match.title,
            artist: match.artist?.name || seed.artist,
            album: match.album?.title || "",
            duration: match.duration || 0,
            cover: match.album?.cover || currentTrack?.cover || "",
            addedAt: Date.now(),
            sourceType: "deezer",
          };
          external.current.set(nextTrack.id, nextTrack);
          setQueue(old => [...old, nextTrack.id]);
          rememberPlayed(currentId);
          void play(nextTrack.id);
          return;
        }
      }
      // 2) Fallback: YouTube filtrado ancorado no artista-semente / gênero.
      const q = seed.genre
        ? `${seed.artist} ${seed.genre} musicas parecidas`
        : `${seed.artist || seed.title} official audio`;
      const yt = await searchYouTubeTracks(q.trim(), undefined, currentTrack?.duration || 0);
      const nextYt = yt.items.find(item =>
        !seen.has(`youtube:${item.videoId}`) && (!item.duration || item.duration >= 60));
      if (nextYt) {
        const nextTrack: Track = {
          id: `youtube:${nextYt.videoId}`,
          title: nextYt.title,
          artist: nextYt.channelTitle || seed.artist || "YouTube",
          album: "Autoplay",
          duration: nextYt.duration || 0,
          cover: nextYt.thumbnail || `https://i.ytimg.com/vi/${nextYt.videoId}/mqdefault.jpg`,
          addedAt: Date.now(),
          youtubeId: nextYt.videoId,
          sourceType: "youtube",
        };
        external.current.set(nextTrack.id, nextTrack);
        setQueue(old => [...old, nextTrack.id]);
        rememberPlayed(currentId);
        void play(nextTrack.id);
        return;
      }
      setPlaying(false);
    } finally {
      fetchingNext.current = false;
    }
  }

  function step(direction: number, ended = false) {
    if (!currentId) return;
    if (ended && repeat === "one") {
      if (ytActive.current && ytPlayer.current) { ytPlayer.current.seekTo(0, true); ytPlayer.current.playVideo(); return; }
      if (element.current) { element.current.currentTime = 0; void element.current.play().catch(() => notify("Falha na reprodução.")); }
      return;
    }
    if (ended) {
      const done = getTrack(currentId);
      if (done) recordTasteSignal(userId, "complete", { artist: done.artist, genre: done.genre });
    } else if (direction > 0 && position > 0 && position < 20) {
      const skipped = getTrack(currentId);
      if (skipped) recordTasteSignal(userId, "skip", { artist: skipped.artist, genre: skipped.genre });
    }
    if (direction < 0) {
      // Voltar sempre retorna para a última música escutada no histórico.
      while (playHistory.current.length && playHistory.current[playHistory.current.length - 1] === currentId) {
        playHistory.current.pop();
      }
      const prevId = playHistory.current.pop();
      if (prevId) {
        void play(prevId);
        return;
      }
      if (queue.length > 1) {
        const idx = queue.indexOf(currentId);
        const fallback = queue[(idx - 1 + queue.length) % queue.length];
        if (fallback) void play(fallback);
      }
      return;
    }
    const index = queue.indexOf(currentId);
    const hasNext = index >= 0 && index < queue.length - 1;
    if (shuffle && queue.length > 1) {
      const seen = new Set(playHistory.current.slice(-10));
      const choices = queue.filter(id => id !== currentId && !seen.has(id));
      const pool = choices.length ? choices : queue.filter(id => id !== currentId);
      const nextId = pool[Math.floor(Math.random() * pool.length)];
      if (nextId) {
        rememberPlayed(currentId);
        void play(nextId);
        return;
      }
    }
    if (hasNext) {
      rememberPlayed(currentId);
      void play(queue[index + 1]);
      return;
    }
    if (repeat === "all" && queue.length > 1) {
      rememberPlayed(currentId);
      void play(queue[0]);
      return;
    }
    // Sem próxima música manual na fila: só puxa recomendada se Autoplay estiver ativo.
    if (!settingsRef.current.autoplayEnabled) {
      setPlaying(false);
      return;
    }
    void autoplayRelated();
  }
  stepRef.current = step;
  toggleRef.current = toggle;
  playActionRef.current = () => {
    userPaused.current = false;
    if (ytActive.current && ytPlayer.current) {
      try { ytPlayer.current.playVideo(); } catch { /* ignore */ }
      return;
    }
    const el = element.current;
    if (el && currentId && el.paused) void el.play().catch(() => notify("Não foi possível retomar a reprodução."));
  };
  pauseActionRef.current = () => {
    userPaused.current = true;
    if (ytActive.current && ytPlayer.current) {
      try { ytPlayer.current.pauseVideo(); } catch { /* ignore */ }
      return;
    }
    element.current?.pause();
  };
  function seek(n: number) {
    const clamped = Math.max(0, duration ? Math.min(duration, n) : n);
    if (ytActive.current && ytPlayer.current) {
      ytPlayer.current.seekTo(clamped, true);
      setPosition(clamped);
      return;
    }
    if (element.current && duration) { element.current.currentTime = clamped; setPosition(element.current.currentTime); }
  }
  seekRef.current = seek;
  const goPrevious = () => { if (position > 3) seek(0); else step(-1); };
  prevRef.current = goPrevious;
  const value: Player = {
    current, playing, position, duration, volume, shuffle, repeat, queue, expanded, getTrack,
    playExternal: track => {
      if (currentId && currentId !== track.id) rememberPlayed(currentId);
      pendingResumeSeek.current = 0;
      autoplaySeed.current = { artist: track.artist, genre: track.genre, title: track.title };
      external.current.set(track.id, track);
      recordTasteSignal(userId, "play", { artist: track.artist, genre: track.genre });
      if (settingsRef.current.openNowPlayingOnPlay) setExpanded(true);
      // Persist track metadata in library so Histórico / Favoritas / Álbuns / Artistas always reflect played tracks.
      update(old => ({
        ...old,
        tracks: old.tracks.some(t => t.id === track.id) ? old.tracks : [track, ...old.tracks],
        history: [track.id, ...old.history.filter(id => id !== track.id)].slice(0, 100),
      }));
      void play(track.id, queue.includes(track.id) ? queue : [track.id]);
    },
    play: (id, list) => {
      if (currentId && currentId !== id) rememberPlayed(currentId);
      void play(id, list ?? (queue.includes(id) ? queue : [id]));
    },
    playNext: track => {
      external.current.set(track.id, track);
      setQueue(old => {
        const filtered = old.filter(id => id !== track.id);
        const idx = currentId ? filtered.indexOf(currentId) : -1;
        if (idx >= 0) {
          const next = [...filtered];
          next.splice(idx + 1, 0, track.id);
          return next;
        }
        return [track.id, ...filtered];
      });
      notify(`"${track.title}" tocará em seguida.`);
    },
    enqueueTrack: track => {
      external.current.set(track.id, track);
      setQueue(old => [...old, track.id]);
      notify(`"${track.title}" adicionada à fila.`);
    },
    toggle, next: () => step(1), previous: goPrevious,
    seek, setVolume, setShuffle, cycleRepeat: () => setRepeat(old => old === "off" ? "all" : old === "all" ? "one" : "off"),
    enqueue: id => { setQueue(old => [...old, id]); notify("Música adicionada à fila."); },
    removeQueue: index => setQueue(old => old.filter((_, i) => i !== index)),
    setExpanded,
  };
  return <Context.Provider value={value}>
    <div ref={ytContainer} className="yt-player-host" aria-hidden="true" />
    <audio ref={element} preload="metadata" {...({ playsInline: true } as Record<string, unknown>)}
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
