import { useEffect, useMemo, useRef, useState } from "react";
import { getLyrics, parseLrc, type Lyrics } from "../services/musicApi";
import type { Track } from "./types";

export function useTrackLyrics(track?: Track) {
  const [data, setData] = useState<Lyrics | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [attempt, setAttempt] = useState(0);
  const title = track?.title || "", artist = track?.artist || "", album = track?.album || "", duration = track?.duration || 0;
  useEffect(() => {
    if (!title || !artist || artist === "Artista desconhecido") { setData(null); setState("idle"); return; }
    const controller = new AbortController();
    setData(null); setState("loading");
    getLyrics(title, artist, album === "Importados" ? "" : album, duration, controller.signal)
      .then(result => { if (!controller.signal.aborted) { setData(result); setState("ready"); } })
      .catch(() => { if (!controller.signal.aborted) setState("error"); });
    return () => controller.abort();
  }, [title, artist, album, duration, attempt]);
  return { data, state, retry: () => setAttempt(n => n + 1) };
}
export function LyricsPanel({ lyrics, position }: { lyrics: ReturnType<typeof useTrackLyrics>; position: number }) {
  const lines = useMemo(() => parseLrc(lyrics.data?.syncedLyrics || ""), [lyrics.data?.syncedLyrics]);
  const active = lines.reduce((found, line, index) => line.at <= position ? index : found, -1);
  const activeLine = useRef<HTMLParagraphElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = panel.current, line = activeLine.current;
    if (container && line) container.scrollTo({ top: Math.max(0, line.offsetTop - container.clientHeight / 3), behavior: "auto" });
  }, [active]);
  if (lyrics.state === "loading") return <p className="muted">Buscando letra…</p>;
  if (lyrics.state === "error") return <p className="muted">Letras indisponíveis. <button className="section-link" onClick={lyrics.retry}>Tentar novamente</button></p>;
  if (lines.length) return <div className="lyrics-text" ref={panel}>{lines.map((line, i) =>
    <p key={`${line.at}-${i}`} ref={i === active ? activeLine : undefined} className={i === active ? "lyric-active" : ""}>{line.text || " "}</p>)}</div>;
  if (lyrics.data?.plainLyrics) return <div className="lyrics-text plain-lyrics">{lyrics.data.plainLyrics}</div>;
  return <p className="muted">Letra não encontrada. Confira o título e o artista nas informações da faixa.</p>;
}
