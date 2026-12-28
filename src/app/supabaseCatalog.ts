import type { CatalogSource } from "./storage";
import { art, type Track } from "./types";

type Row = { id: string; title: string; artist: string; album: string; duration: number; cover_url: string; audio_url: string; source_type: string; posted_by: string; created_at: string };
const audioUrls = new Map<string, string>();
export const supabaseCatalog: CatalogSource = {
  async listTracks() {
    const response = await fetch("/api/tracks");
    if (response.status === 503) return [];
    if (!response.ok) throw new Error("Catálogo indisponível.");
    const rows: Row[] = await response.json();
    if (!Array.isArray(rows)) throw new Error("Resposta inválida.");
    audioUrls.clear();
    return rows.filter(row => row.source_type === "upload" && row.audio_url).map((row): Track => {
      const id = `supabase:${row.id}`;
      audioUrls.set(id, row.audio_url);
      return { id, title: row.title, artist: row.artist, album: row.album, duration: row.duration,
        cover: row.cover_url || art(1), postedBy: row.posted_by || "Anônimo", addedAt: Date.parse(row.created_at) || 0 };
    });
  },
  async getAudio(id) {
    const url = audioUrls.get(id);
    if (!url) throw new Error("Faixa indisponível.");
    const response = await fetch(url);
    if (!response.ok) throw new Error("Áudio indisponível.");
    return response.blob();
  },
};
