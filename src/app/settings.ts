export type WaveSettings = {
  crossfadeEnabled: boolean;
  crossfadeSeconds: number;
  lowGraphics: boolean;
};

const SETTINGS_KEY = "wave_settings";

export const defaultSettings: WaveSettings = {
  crossfadeEnabled: false,
  crossfadeSeconds: 4,
  lowGraphics: false,
};

export function loadSettings(): WaveSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaultSettings;
    const parsed = JSON.parse(raw) as Partial<WaveSettings>;
    return {
      crossfadeEnabled: Boolean(parsed.crossfadeEnabled),
      crossfadeSeconds: Math.min(8, Math.max(2, Number(parsed.crossfadeSeconds) || 4)),
      lowGraphics: Boolean(parsed.lowGraphics),
    };
  } catch {
    return defaultSettings;
  }
}

export function saveSettings(next: WaveSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent("wave-settings-updated", { detail: next }));
  } catch { /* armazenamento indisponível */ }
}
