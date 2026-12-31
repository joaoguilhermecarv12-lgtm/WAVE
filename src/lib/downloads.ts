import { scopedKey } from "./userScope";
import { deleteAudio, localAudio, saveAudio } from "@/app/storage";
import type { Track } from "@/app/types";

export type OfflineTrack = Track & { downloadedAt: number; sizeBytes: number };

const listKey = (userId?: string | null) => scopedKey(userId, "downloads");

export function listDownloads(userId?: string | null): OfflineTrack[] {
  try {
    const raw = localStorage.getItem(listKey(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

function saveDownloadsList(userId: string | undefined | null, items: OfflineTrack[]) {
  try {
    localStorage.setItem(listKey(userId), JSON.stringify(items));
    window.dispatchEvent(new Event("wave-downloads-updated"));
  } catch { /* armazenamento indisponível */ }
}

export function isDownloaded(userId: string | undefined | null, trackId: string): boolean {
  return listDownloads(userId).some(t => t.id === trackId);
}

export async function downloadTrackOffline(
  userId: string | undefined | null,
  track: Track
): Promise<{ ok: boolean; reason?: string }> {
  // Fontes via iframe do YouTube não permitem download direto de áudio.
  if (track.id.startsWith("youtube:") || track.sourceType === "youtube") {
    return {
      ok: false,
      reason: "Esta fonte (YouTube) não permite download direto para uso offline.",
    };
  }
  try {
    // Arquivo já local no IndexedDB: apenas registra na aba Downloads.
    if (!track.id.startsWith("deezer:") && !track.id.startsWith("supabase:")) {
      const existing = await localAudio.getAudio(track.id).catch(() => null);
      if (!existing) return { ok: false, reason: "Arquivo local não encontrado para esta faixa." };
      const list = listDownloads(userId).filter(t => t.id !== track.id);
      list.unshift({ ...track, downloadedAt: Date.now(), sizeBytes: existing.size || 0 });
      saveDownloadsList(userId, list);
      return { ok: true };
    }

    // Upload da comunidade hospedado no Supabase Storage (URL pública MP3).
    if (track.id.startsWith("supabase:")) {
      const targetId = track.id.slice(9);
      const listRes = await fetch("/api/tracks").then(r => r.ok ? r.json() : []).catch(() => []);
      const row = Array.isArray(listRes) ? listRes.find((r: { id?: string; source_type?: string; audio_url?: string }) =>
        r.id === targetId && r.source_type === "upload" && typeof r.audio_url === "string" && r.audio_url.startsWith("https://")
      ) : null;
      if (!row?.audio_url) {
        return { ok: false, reason: "Arquivo de áudio não disponível para download." };
      }
      const audioRes = await fetch(row.audio_url);
      if (!audioRes.ok) return { ok: false, reason: "Falha ao baixar o arquivo do servidor." };
      const blob = await audioRes.blob();
      await saveAudio(track.id, blob);
      const list = listDownloads(userId).filter(t => t.id !== track.id);
      list.unshift({ ...track, downloadedAt: Date.now(), sizeBytes: blob.size || 0 });
      saveDownloadsList(userId, list);
      return { ok: true };
    }

    // Faixa externa com URL direta autorizada (EXTERNAL_AUDIO_API_URL).
    if (track.id.startsWith("deezer:")) {
      const res = await fetch(`/api/external-audio?id=${encodeURIComponent(track.id.slice(7))}`);
      const data = res.ok ? await res.json().catch(() => null) : null;
      const audioUrl = data?.audioUrl;
      if (!audioUrl) {
        return { ok: false, reason: "Download indisponível: configure EXTERNAL_AUDIO_API_URL com áudio direto autorizado." };
      }
      const audioRes = await fetch(audioUrl);
      if (!audioRes.ok) return { ok: false, reason: "Falha ao baixar o arquivo de áudio." };
      const blob = await audioRes.blob();
      await saveAudio(track.id, blob);
      const list = listDownloads(userId).filter(t => t.id !== track.id);
      list.unshift({ ...track, downloadedAt: Date.now(), sizeBytes: blob.size || 0 });
      saveDownloadsList(userId, list);
      return { ok: true };
    }

    return { ok: false, reason: "Download indisponível para esta fonte de áudio." };
  } catch {
    return { ok: false, reason: "Erro ao salvar música para reprodução offline." };
  }
}

export async function removeDownload(userId: string | undefined | null, trackId: string) {
  const list = listDownloads(userId).filter(t => t.id !== trackId);
  saveDownloadsList(userId, list);
  if (trackId.startsWith("deezer:")) {
    await deleteAudio(trackId).catch(() => {});
  }
}

export async function clearAllDownloads(userId: string | undefined | null) {
  const items = listDownloads(userId);
  for (const item of items) {
    if (item.id.startsWith("deezer:")) {
      await deleteAudio(item.id).catch(() => {});
    }
  }
  saveDownloadsList(userId, []);
}

export async function estimateStorageUsage(): Promise<{ usedMB: number; quotaMB: number }> {
  try {
    if (navigator.storage?.estimate) {
      const { usage = 0, quota = 0 } = await navigator.storage.estimate();
      return {
        usedMB: Math.round((usage / (1024 * 1024)) * 10) / 10,
        quotaMB: Math.round(quota / (1024 * 1024)),
      };
    }
  } catch { /* unsupported */ }
  return { usedMB: 0, quotaMB: 0 };
}
