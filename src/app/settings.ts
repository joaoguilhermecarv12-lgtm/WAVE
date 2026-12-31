import { scopedKey } from "@/lib/userScope";

export type WaveSettings = {
  autoplayEnabled: boolean;
  crossfadeEnabled: boolean;
  crossfadeSeconds: number;
  normalizeVolume: boolean;
  audioQuality: "high" | "standard" | "saver";
  uiDensity: "comfortable" | "compact";
  compactLibrary: boolean;
  openNowPlayingOnPlay: boolean;
  lowGraphics: boolean;
  // Preferência local exclusiva do aparelho (Electron)
  minimizeToTray: boolean;
};

const DEVICE_TRAY_KEY = "wave_device_minimize_to_tray";

export const defaultSettings: WaveSettings = {
  autoplayEnabled: true,
  crossfadeEnabled: false,
  crossfadeSeconds: 4,
  normalizeVolume: false,
  audioQuality: "high",
  uiDensity: "comfortable",
  compactLibrary: false,
  openNowPlayingOnPlay: false,
  lowGraphics: false,
  minimizeToTray: false,
};

function readDeviceTray(): boolean {
  try { return localStorage.getItem(DEVICE_TRAY_KEY) === "true"; } catch { return false; }
}

export function loadSettings(userId?: string | null): WaveSettings {
  try {
    const raw = localStorage.getItem(scopedKey(userId, "settings")) || localStorage.getItem("wave_settings");
    const parsed = raw ? (JSON.parse(raw) as Partial<WaveSettings>) : {};
    return {
      autoplayEnabled: parsed.autoplayEnabled !== undefined ? Boolean(parsed.autoplayEnabled) : true,
      crossfadeEnabled: Boolean(parsed.crossfadeEnabled),
      crossfadeSeconds: Math.min(8, Math.max(2, Number(parsed.crossfadeSeconds) || 4)),
      normalizeVolume: Boolean(parsed.normalizeVolume),
      audioQuality: parsed.audioQuality === "standard" || parsed.audioQuality === "saver" ? parsed.audioQuality : "high",
      uiDensity: parsed.uiDensity === "compact" ? "compact" : "comfortable",
      compactLibrary: Boolean(parsed.compactLibrary),
      openNowPlayingOnPlay: Boolean(parsed.openNowPlayingOnPlay),
      lowGraphics: Boolean(parsed.lowGraphics),
      minimizeToTray: readDeviceTray(),
    };
  } catch {
    return { ...defaultSettings, minimizeToTray: readDeviceTray() };
  }
}

export function saveSettings(next: WaveSettings, userId?: string | null) {
  try {
    const { minimizeToTray, ...syncable } = next;
    localStorage.setItem(scopedKey(userId, "settings"), JSON.stringify(syncable));
    localStorage.setItem("wave_settings", JSON.stringify(syncable));
    localStorage.setItem(DEVICE_TRAY_KEY, String(Boolean(minimizeToTray)));
    window.dispatchEvent(new CustomEvent("wave-settings-updated", { detail: next }));
    void window.waveDesktop?.setMinimizeToTray?.(Boolean(minimizeToTray));
  } catch { /* armazenamento indisponível */ }
}

export function syncableSettings(s: WaveSettings): Omit<WaveSettings, "minimizeToTray"> {
  const { minimizeToTray: _localOnly, ...rest } = s;
  return rest;
}
