import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Languages } from "lucide-react";
import { getLyrics, parseLrc, type Lyrics, type LrcLine } from "../services/musicApi";
import type { Track } from "./types";

const translationCache = new Map<string, string[]>();

const OFFSET_PREFIX = "wave_lyrics_offset:";

function loadOffset(trackId?: string): number {
  if (!trackId) return 0;
  try {
    const v = Number(localStorage.getItem(OFFSET_PREFIX + trackId));
    return Number.isFinite(v) ? Math.max(-15, Math.min(15, v)) : 0;
  } catch { return 0; }
}

function saveOffset(trackId: string, value: number) {
  try {
    if (Math.abs(value) < 0.05) localStorage.removeItem(OFFSET_PREFIX + trackId);
    else localStorage.setItem(OFFSET_PREFIX + trackId, value.toFixed(1));
  } catch { /* armazenamento indisponível */ }
}

export function useTrackLyrics(track?: Track, liveDuration = 0) {
  const [data, setData] = useState<Lyrics | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [attempt, setAttempt] = useState(0);
  const title = track?.title || "", artist = track?.artist || "", album = track?.album || "";
  const duration = Math.round(liveDuration > 0 ? liveDuration : (track?.duration || 0));
  useEffect(() => {
    if (!title || !artist || artist === "Artista desconhecido") { setData(null); setState("idle"); return; }
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort("timeout"), 20000);
    setData(null); setState("loading");
    getLyrics(title, artist, album === "Importados" || album === "YouTube" || album === "Autoplay" ? "" : album, duration, controller.signal)
      .then(result => { if (!controller.signal.aborted) { setData(result); setState("ready"); } })
      .catch(() => { if (!controller.signal.aborted || controller.signal.reason === "timeout") setState("error"); })
      .finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); controller.abort(); };
  }, [title, artist, album, duration, attempt]);
  return { data, state, retry: () => setAttempt(n => n + 1) };
}

export function activeLyric(lines: LrcLine[], position: number) {
  let low = 0, high = lines.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (lines[mid].at <= position) low = mid + 1; else high = mid;
  }
  return low - 1;
}
const SyncedLines = memo(function SyncedLines({ lines, translations, active, onSeek }: { lines: LrcLine[]; translations?: string[] | null; active: number; onSeek?: (seconds: number) => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const current = useRef<HTMLButtonElement>(null);
  const manualUntil = useRef(0);
  const pauseAutoScroll = () => { manualUntil.current = Date.now() + 4500; };
  useEffect(() => {
    const box = panel.current, line = current.current;
    if (!box || !line || active < 0 || Date.now() < manualUntil.current) return;
    // Scroll strictly inside the lyrics container without moving the outer page/dialog.
    const top = line.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - box.clientHeight / 2 + line.clientHeight / 2;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    box.scrollTo({ top: Math.max(0, top), behavior: reduced ? "auto" : "smooth" });
  }, [active]);
  return (
    <div
      className="lyrics-text synced-lyrics apple-lyrics"
      ref={panel}
      tabIndex={0}
      aria-label="Letra sincronizada"
      onWheel={pauseAutoScroll}
      onTouchStart={pauseAutoScroll}
    >
      {lines.map((line, i) => {
        const dist = active < 0 ? i : Math.abs(i - active);
        const cls = i === active ? "lyric-active"
          : i < active ? (dist === 1 ? "lyric-past lyric-near" : "lyric-past lyric-far")
          : dist === 1 ? "lyric-next lyric-near" : "lyric-far";
        const translated = translations?.[i]?.trim();
        const showTrans = translated && translated.toLowerCase() !== line.text.toLowerCase();
        return <button
          key={`${line.at}-${i}`}
          type="button"
          ref={i === active ? current : undefined}
          className={`lyric-line ${cls}`}
          onClick={() => { manualUntil.current = 0; onSeek?.(line.at); }}
          aria-current={i === active ? "true" : undefined}
        >
          <span>{line.text || " "}</span>
          {showTrans && <small className="lyric-translation">({translated})</small>}
        </button>;
      })}
    </div>
  );
});
export function LyricsPanel({ lyrics, position, trackId, onSeek }: { lyrics: ReturnType<typeof useTrackLyrics>; position: number; trackId?: string; onSeek?: (seconds: number) => void }) {
  const [offset, setOffset] = useState(() => loadOffset(trackId));
  const [showPt, setShowPt] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [translatedLines, setTranslatedLines] = useState<string[] | null>(null);
  const [translateError, setTranslateError] = useState("");
  useEffect(() => {
    setOffset(loadOffset(trackId));
    setShowPt(false);
    setTranslatedLines(null);
    setTranslateError("");
  }, [trackId]);
  const nudge = (delta: number) => {
    const next = Math.max(-15, Math.min(15, Math.round((offset + delta) * 10) / 10));
    setOffset(next);
    if (trackId) saveOffset(trackId, next);
  };
  const reset = () => {
    setOffset(0);
    if (trackId) saveOffset(trackId, 0);
  };
  const lines = useMemo(() => parseLrc(lyrics.data?.syncedLyrics || ""), [lyrics.data?.syncedLyrics]);
  const plainArray = useMemo(() => (lyrics.data?.plainLyrics || "").split(/\r?\n/), [lyrics.data?.plainLyrics]);

  const toggleTranslate = async (sourceLines: string[]) => {
    if (showPt) { setShowPt(false); return; }
    setTranslateError("");
    const cacheKey = `${trackId || "t"}:${sourceLines.length}`;
    const hit = translationCache.get(cacheKey);
    if (hit) { setTranslatedLines(hit); setShowPt(true); return; }
    setTranslating(true);
    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lines: sourceLines, target: "pt" }),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (Array.isArray(data?.lines)) {
        translationCache.set(cacheKey, data.lines);
        setTranslatedLines(data.lines);
        setShowPt(true);
      }
    } catch {
      setTranslateError("Tradução indisponível.");
    } finally {
      setTranslating(false);
    }
  };

  if (lyrics.state === "loading") return <p className="muted" role="status">Buscando letra…</p>;
  if (lyrics.state === "error") return <p className="muted" role="status">Letras indisponíveis. <button className="section-link" onClick={lyrics.retry}>Tentar novamente</button></p>;
  if (lines.length) {
    const active = activeLyric(lines, Math.max(0, position + offset));
    return (
      <>
        <div className="lyrics-offset-bar" aria-label="Opções da letra">
          <button
            type="button"
            className={`lyrics-translate-btn ${showPt ? "is-on" : ""}`}
            disabled={translating}
            onClick={() => void toggleTranslate(lines.map(l => l.text))}
          >
            <Languages size={13} /> {translating ? "Traduzindo…" : showPt ? "Ocultar PT" : "Traduzir PT"}
          </button>
          <span className="lyrics-offset-spacer" />
          <span>Sincronia</span>
          <button type="button" onClick={() => nudge(-0.5)} aria-label="Adiantar letra em 0,5 segundo">−0.5s</button>
          <button type="button" className="lyrics-offset-val" onClick={reset} title="Resetar ajuste">{offset > 0 ? `+${offset.toFixed(1)}s` : `${offset.toFixed(1)}s`}</button>
          <button type="button" onClick={() => nudge(0.5)} aria-label="Atrasar letra em 0,5 segundo">+0.5s</button>
        </div>
        {translateError && <p className="muted" role="status">{translateError}</p>}
        <SyncedLines lines={lines} translations={showPt ? translatedLines : null} active={active} onSeek={t => onSeek?.(Math.max(0, t - offset))} />
      </>
    );
  }
  if (lyrics.data?.plainLyrics) return (
    <>
      <div className="lyrics-offset-bar">
        <button
          type="button"
          className={`lyrics-translate-btn ${showPt ? "is-on" : ""}`}
          disabled={translating}
          onClick={() => void toggleTranslate(plainArray)}
        >
          <Languages size={13} /> {translating ? "Traduzindo…" : showPt ? "Ocultar PT" : "Traduzir PT"}
        </button>
        <span className="lyrics-offset-spacer" />
        <span className="muted">Sem sincronização</span>
      </div>
      {translateError && <p className="muted" role="status">{translateError}</p>}
      <div className="lyrics-text plain-lyrics" tabIndex={0}>
        {plainArray.map((line, i) => {
          const translated = showPt ? translatedLines?.[i]?.trim() : "";
          const showTrans = translated && translated.toLowerCase() !== line.trim().toLowerCase();
          return (
            <div key={i} className="plain-lyric-row">
              <span>{line || " "}</span>
              {showTrans && <small className="lyric-translation">({translated})</small>}
            </div>
          );
        })}
      </div>
    </>
  );
  return <p className="muted">{lyrics.state === "idle" ? "Informe título e artista para buscar a letra." : "Letra não encontrada. Confira o título e o artista da faixa."}</p>;
}
