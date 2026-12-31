import { useState } from "react";
import { Shuffle } from "lucide-react";
import { useLibrary } from "./LibraryProvider";
import { usePlayer } from "./PlayerProvider";
import { useAuth } from "@/auth/AuthProvider";
import { getTopTasteArtists } from "@/lib/tasteProfile";
import { getChart } from "../services/musicApi";
import { toExternalTrack } from "../services/externalAudio";
import { searchYouTubeTracks } from "../services/youtubePlayer";
import type { Track } from "./types";

const SURPRISE_QUERIES = [
  "top brasil music",
  "pop hits official audio",
  "rap trap brasil",
  "indie chill vibes",
  "lofi beats mix",
];

export function SurpriseButton() {
  const { library, notify } = useLibrary();
  const { user } = useAuth();
  const player = usePlayer();
  const [loading, setLoading] = useState(false);

  async function play() {
    if (loading) return;
    setLoading(true);
    try {
      const recent = new Set(library.history.slice(0, 12));
      if (player.current) recent.add(player.current.id);

      // 0) Usa perfil de afinidade (artistas com maior pontuação) em ~50% das descobertas.
      const topArtists = getTopTasteArtists(user?.id, 4);
      if (topArtists.length && Math.random() < 0.6) {
        const tasteArtist = topArtists[Math.floor(Math.random() * topArtists.length)];
        const yt = await searchYouTubeTracks(`${tasteArtist} official audio`);
        const ytChoices = yt.items.filter(item => !recent.has(`youtube:${item.videoId}`) && (!item.duration || item.duration >= 60));
        if (ytChoices.length) {
          const picked = ytChoices[Math.floor(Math.random() * ytChoices.length)];
          player.playExternal({
            id: `youtube:${picked.videoId}`,
            title: picked.title,
            artist: picked.channelTitle || tasteArtist,
            album: "Descoberta Wave.",
            duration: picked.duration || 0,
            cover: picked.thumbnail || `https://i.ytimg.com/vi/${picked.videoId}/mqdefault.jpg`,
            addedAt: Date.now(),
            youtubeId: picked.videoId,
            sourceType: "youtube",
          });
          return;
        }
      }

      // 1) Tenta buscar uma faixa em alta no catálogo Deezer (metadados) fora do histórico recente.
      try {
        const chart = await getChart();
        const chartChoices = chart.tracks.filter(t => !recent.has(`deezer:${t.id}`));
        const pool = chartChoices.length ? chartChoices : chart.tracks;
        if (pool.length) {
          const picked = toExternalTrack(pool[Math.floor(Math.random() * pool.length)]);
          player.playExternal(picked);
          return;
        }
      } catch { /* fallback abaixo */ }

      // 2) Fallback: YouTube Data API v3 (/api/youtube-search).
      const q = SURPRISE_QUERIES[Math.floor(Math.random() * SURPRISE_QUERIES.length)];
      const yt = await searchYouTubeTracks(q);
      const ytChoices = yt.items.filter(item => !recent.has(`youtube:${item.videoId}`));
      const ytPool = ytChoices.length ? ytChoices : yt.items;
      if (ytPool.length) {
        const picked = ytPool[Math.floor(Math.random() * ytPool.length)];
        const track: Track = {
          id: `youtube:${picked.videoId}`,
          title: picked.title,
          artist: picked.channelTitle || "YouTube",
          album: "Descoberta Wave.",
          duration: 0,
          cover: picked.thumbnail || `https://i.ytimg.com/vi/${picked.videoId}/mqdefault.jpg`,
          addedAt: Date.now(),
          youtubeId: picked.videoId,
          sourceType: "youtube",
        };
        player.playExternal(track);
        return;
      }

      // 3) Fallback: biblioteca local.
      if (library.tracks.length) {
        let choices = library.tracks.filter(t => !recent.has(t.id));
        if (!choices.length) choices = library.tracks;
        const picked = choices[Math.floor(Math.random() * choices.length)];
        player.play(picked.id, [picked.id, ...library.tracks.filter(t => t.id !== picked.id).map(t => t.id)]);
        return;
      }

      notify("Não foi possível encontrar uma música surpresa agora.");
    } catch {
      notify("Erro ao buscar música surpresa.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <button className="surprise-glass" disabled={loading} onClick={() => void play()}>
      <Shuffle size={17} /> {loading ? "Buscando…" : "Surpreender"}
    </button>
  );
}
