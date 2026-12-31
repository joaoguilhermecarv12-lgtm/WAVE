import { art, type Track } from "../app/types";
import type { CatalogTrack } from "./musicApi";

export const toExternalTrack = (t: CatalogTrack): Track => ({
  id: `deezer:${t.id}`, title: t.title, artist: t.artist?.name || "", album: t.album?.title || "",
  duration: t.duration, cover: t.album?.cover || art(1), addedAt: Date.now(), sourceType: "deezer",
});

export async function resolveExternalAudio(id: string): Promise<{ url: string; preview: boolean }> {
  const custom = await fetch(`/api/external-audio?id=${encodeURIComponent(id)}`)
    .then(r => r.ok ? r.json() : null).catch(() => null);
  if (custom?.audioUrl) return { url: custom.audioUrl, preview: false };
  throw new Error("Áudio indisponível para esta faixa.");
}
