import { memo, useEffect, useMemo, useRef, useState } from "react";
import { getLyrics, parseLrc, type Lyrics, type LrcLine } from "../services/musicApi";
import type { Track } from "./types";

export function useTrackLyrics(track?: Track) {
  const [data, setData] = useState<Lyrics | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [attempt, setAttempt] = useState(0);
  const title = track?.title || "", artist = track?.artist || "", album = track?.album || "", duration = track?.duration || 0;
  useEffect(() => {
    if (!title || !artist || artist === "Artista desconhecido") { setData(null); setState("idle"); return; }
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort("timeout"), 20000);
    setData(null); setState("loading");
    getLyrics(title, artist, album === "Importados" ? "" : album, duration, controller.signal)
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
const SyncedLines = memo(function SyncedLines({ lines, active, onSeek }: { lines: LrcLine[]; active: number; onSeek?: (seconds: number) => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const current = useRef<HTMLButtonElement>(null);
  const manualUntil = useRef(0);
  const pauseAutoScroll = () => { manualUntil.current = Date.now() + 4500; };
  useEffect(() => {
    const line = current.current;
    if (!line || active < 0 || Date.now() < manualUntil.current) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    line.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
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
        return <button
          key={`${line.at}-${i}`}
          type="button"
          ref={i === active ? current : undefined}
          className={`lyric-line ${cls}`}
          onClick={() => { manualUntil.current = 0; onSeek?.(line.at); }}
          aria-current={i === active ? "true" : undefined}
        >
          {line.text || " "}
        </button>;
      })}
    </div>
  );
});
export function LyricsPanel({ lyrics, position, onSeek }: { lyrics: ReturnType<typeof useTrackLyrics>; position: number; onSeek?: (seconds: number) => void }) {
  const lines = useMemo(() => parseLrc(lyrics.data?.syncedLyrics || ""), [lyrics.data?.syncedLyrics]);
  if (lyrics.state === "loading") return <p className="muted" role="status">Buscando letra…</p>;
  if (lyrics.state === "error") return <p className="muted" role="status">Letras indisponíveis. <button className="section-link" onClick={lyrics.retry}>Tentar novamente</button></p>;
  if (lines.length) return <SyncedLines lines={lines} active={activeLyric(lines, position)} onSeek={onSeek} />;
  if (lyrics.data?.plainLyrics) return <><p className="muted">Letra sem sincronização disponível.</p><div className="lyrics-text plain-lyrics" tabIndex={0}>{lyrics.data.plainLyrics}</div></>;
  return <p className="muted">{lyrics.state === "idle" ? "Informe título e artista para buscar a letra." : "Letra não encontrada. Confira o título e o artista da faixa."}</p>;
}
