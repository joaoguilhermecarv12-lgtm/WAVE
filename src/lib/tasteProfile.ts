import { scopedKey } from "./userScope";

export type TasteProfile = {
  artists: Record<string, number>;
  genres: Record<string, number>;
  keywords: Record<string, number>;
  updatedAt: number;
};

const emptyProfile = (): TasteProfile => ({
  artists: {},
  genres: {},
  keywords: {},
  updatedAt: Date.now(),
});

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function loadTasteProfile(userId: string | undefined | null): TasteProfile {
  try {
    const raw = localStorage.getItem(scopedKey(userId, "taste_profile"));
    if (!raw) return emptyProfile();
    const parsed = JSON.parse(raw) as Partial<TasteProfile>;
    return {
      artists: parsed.artists && typeof parsed.artists === "object" ? parsed.artists : {},
      genres: parsed.genres && typeof parsed.genres === "object" ? parsed.genres : {},
      keywords: parsed.keywords && typeof parsed.keywords === "object" ? parsed.keywords : {},
      updatedAt: Number(parsed.updatedAt) || Date.now(),
    };
  } catch {
    return emptyProfile();
  }
}

function saveTasteProfile(userId: string | undefined | null, profile: TasteProfile) {
  try {
    profile.updatedAt = Date.now();
    // Keep top entries bounded so localStorage stays lean.
    for (const field of ["artists", "genres", "keywords"] as const) {
      const entries = Object.entries(profile[field]);
      if (entries.length > 80) {
        entries.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
        profile[field] = Object.fromEntries(entries.slice(0, 80));
      }
    }
    localStorage.setItem(scopedKey(userId, "taste_profile"), JSON.stringify(profile));
  } catch { /* armazenamento indisponível */ }
}

function bump(map: Record<string, number>, rawKey: string | undefined, delta: number) {
  if (!rawKey) return;
  const key = norm(rawKey);
  if (!key || key === "artista desconhecido" || key === "youtube" || key === "autoplay") return;
  map[key] = Math.round(((map[key] || 0) + delta) * 100) / 100;
}

export function recordTasteSignal(
  userId: string | undefined | null,
  signal: "play" | "complete" | "favorite" | "skip" | "search",
  meta: { artist?: string; genre?: string; query?: string }
) {
  const weights: Record<typeof signal, number> = {
    play: 1,
    complete: 2,
    favorite: 4,
    skip: -1.5,
    search: 0.8,
  };
  const profile = loadTasteProfile(userId);
  const delta = weights[signal];
  if (meta.artist) bump(profile.artists, meta.artist, delta);
  if (meta.genre) bump(profile.genres, meta.genre, delta * 0.8);
  if (meta.query && signal === "search") {
    for (const word of norm(meta.query).split(/\s+/).filter(w => w.length >= 3)) {
      bump(profile.keywords, word, delta);
    }
  }
  saveTasteProfile(userId, profile);
}

export function getTopTasteArtists(userId: string | undefined | null, limit = 5): string[] {
  const profile = loadTasteProfile(userId);
  return Object.entries(profile.artists)
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([artist]) => artist);
}
