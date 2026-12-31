// Official YouTube IFrame Player API loader & helpers (no audio extraction/ripping).
export function extractYouTubeId(input?: string | null): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const u = new URL(trimmed);
    const host = u.hostname.replace(/^www\./, "");
    if (host === "youtu.be") {
      const id = u.pathname.slice(1).split("/")[0];
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com") {
      const v = u.searchParams.get("v");
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
      const parts = u.pathname.split("/").filter(Boolean);
      if (["embed", "shorts", "live"].includes(parts[0]) && /^[A-Za-z0-9_-]{11}$/.test(parts[1] || "")) {
        return parts[1];
      }
    }
  } catch { /* not a valid URL */ }
  return null;
}

export interface YTPlayerInstance {
  loadVideoById: (id: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  setVolume: (volume: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YTGlobal {
  Player: new (
    el: HTMLElement | string,
    options: {
      width?: string | number;
      height?: string | number;
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (e: { target: YTPlayerInstance }) => void;
        onStateChange?: (e: { data: number; target: YTPlayerInstance }) => void;
        onError?: (e: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState: {
    UNSTARTED: -1;
    ENDED: 0;
    PLAYING: 1;
    PAUSED: 2;
    BUFFERING: 3;
    CUED: 5;
  };
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<YTGlobal> | null = null;

export interface YouTubeCandidate {
  videoId: string;
  title: string;
  channelTitle: string;
  thumbnail?: string;
  duration?: number;
}

export interface YouTubeSearchResponse {
  videoId: string | null;
  title?: string;
  channelTitle?: string;
  items: YouTubeCandidate[];
  reason?: "missing_api_key" | "quota_exceeded" | "no_results" | "upstream_error" | "invalid_query" | "network_error";
  error?: string;
  detail?: string;
}

export async function searchYouTubeTracks(query: string, signal?: AbortSignal, duration = 0): Promise<YouTubeSearchResponse> {
  try {
    const qs = new URLSearchParams({ q: query });
    if (Number.isFinite(duration) && duration >= 30) qs.set("duration", String(Math.round(duration)));
    const response = await fetch(`/api/youtube-search?${qs}`, {
      signal,
      headers: { Accept: "application/json" },
    });
    const data = (await response.json().catch(() => null)) as YouTubeSearchResponse | null;
    if (!data) return { videoId: null, items: [], reason: "upstream_error", error: "Resposta inválida de /api/youtube-search." };
    return {
      ...data,
      items: Array.isArray(data.items) ? data.items : data.videoId ? [{ videoId: data.videoId, title: data.title || "", channelTitle: data.channelTitle || "" }] : [],
    };
  } catch (err) {
    return {
      videoId: null,
      items: [],
      reason: "network_error",
      error: err instanceof Error ? err.message : "Falha de rede ao buscar no YouTube.",
    };
  }
}

export function describeYouTubeError(code: number): string {
  switch (code) {
    case 2: return "Parâmetro de vídeo inválido (código 2).";
    case 5: return "Erro no player HTML5 do YouTube (código 5).";
    case 100: return "Vídeo não encontrado ou privado (código 100).";
    case 101:
    case 150: return `Incorporação bloqueada pelo dono do vídeo (código ${code}).`;
    default: return `Erro no player do YouTube (código ${code}).`;
  }
}

export function loadYouTubeAPI(): Promise<YTGlobal> {
  if (typeof window === "undefined") return Promise.reject(new Error("YouTube API unavailable"));
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise<YTGlobal>((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    const timeout = window.setTimeout(() => {
      apiPromise = null;
      reject(new Error("Tempo esgotado ao carregar a API do YouTube."));
    }, 15000);
    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeout);
      prev?.();
      if (window.YT?.Player) resolve(window.YT);
      else reject(new Error("API do YouTube indisponível."));
    };
    const existing = document.querySelector<HTMLScriptElement>('script[src="https://www.youtube.com/iframe_api"]');
    if (!existing) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      script.onerror = () => {
        window.clearTimeout(timeout);
        apiPromise = null;
        reject(new Error("Falha ao carregar o player do YouTube."));
      };
      document.head.appendChild(script);
    }
  });
  return apiPromise;
}
