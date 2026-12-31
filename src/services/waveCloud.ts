import type { SupabaseClient } from "@supabase/supabase-js";
import { art, type Library, type Playlist } from "@/app/types";

// Parte da biblioteca que pertence à conta. Arquivos locais ficam só no aparelho.
export type AccountData = Pick<Library, "playlists" | "favorites" | "savedAlbums" | "followedArtists">;
export const emptyAccount = (): AccountData => ({ playlists: [], favorites: [], savedAlbums: [], followedArtists: [] });
export const pickAccount = (l: AccountData): AccountData =>
  ({ playlists: l.playlists, favorites: l.favorites, savedAlbums: l.savedAlbums, followedArtists: l.followedArtists });

const favoriteKinds = [["track", "favorites"], ["album", "savedAlbums"], ["artist", "followedArtists"]] as const;
const signature = (p: Playlist) => JSON.stringify([p.name, p.description, p.trackIds]);

// Reaplica sobre o servidor o que mudou neste aparelho desde a última sincronização.
export function mergeAccount(base: AccountData, local: AccountData, remote: AccountData): AccountData {
  const list = (b: string[], l: string[], r: string[]) =>
    [...new Set([...r.filter(x => !(b.includes(x) && !l.includes(x))), ...l.filter(x => !b.includes(x))])];
  const before = new Map(base.playlists.map(p => [p.id, p]));
  const mine = new Map(local.playlists.map(p => [p.id, p]));
  const theirs = new Set(remote.playlists.map(p => p.id));
  const playlists = remote.playlists.flatMap(r => {
    const b = before.get(r.id), l = mine.get(r.id);
    if (b && !l) return [];
    if (l && b && signature(l) !== signature(b)) return [l];
    return [{ ...r, cover: l?.cover || r.cover }];
  });
  playlists.push(...local.playlists.filter(p => !theirs.has(p.id) && (!before.has(p.id) || signature(p) !== signature(before.get(p.id)!))));
  return {
    playlists,
    favorites: list(base.favorites, local.favorites, remote.favorites),
    savedAlbums: list(base.savedAlbums, local.savedAlbums, remote.savedAlbums),
    followedArtists: list(base.followedArtists, local.followedArtists, remote.followedArtists),
  };
}

export async function loadProfile(db: SupabaseClient, userId: string) {
  const { data, error } = await db
    .from("wave_profiles")
    .select("id,display_name,avatar_url,username,settings,taste_profile,search_history,play_history")
    .eq("id", userId)
    .maybeSingle();
  if (error) {
    // Fallback compatível caso sync_and_settings.sql ainda não tenha sido rodado no Supabase.
    const basic = await db.from("wave_profiles").select("id,display_name,avatar_url").eq("id", userId).maybeSingle();
    if (basic.error) throw basic.error;
    return basic.data;
  }
  return data;
}
export async function saveProfile(
  db: SupabaseClient,
  userId: string,
  profile: {
    display_name?: string;
    avatar_url?: string;
    username?: string;
    settings?: Record<string, unknown>;
    taste_profile?: Record<string, unknown>;
    search_history?: unknown[];
    play_history?: unknown[];
  }
) {
  const { error } = await db.from("wave_profiles").upsert({ ...profile, id: userId, updated_at: new Date().toISOString() });
  if (error) throw error;
}

export async function loadAccount(db: SupabaseClient, userId: string): Promise<AccountData> {
  const result = emptyAccount();
  const playlists = await db.from("wave_playlists").select("id,name,description,tracks").eq("user_id", userId).order("created_at");
  if (playlists.error) throw playlists.error;
  result.playlists = playlists.data.map(row => ({
    id: row.id, name: row.name, description: row.description || "", cover: art(1),
    trackIds: (Array.isArray(row.tracks) ? row.tracks : []).map((t: any) => typeof t === "string" ? t : t?.id).filter(Boolean),
  }));
  for (let from = 0; ; from += 500) {
    const page = await db.from("wave_favorites").select("item_type,item_id").eq("user_id", userId).order("id").range(from, from + 499);
    if (page.error) throw page.error;
    for (const row of page.data) {
      const kind = favoriteKinds.find(k => k[0] === row.item_type);
      if (kind) result[kind[1]].push(row.item_id);
    }
    if (page.data.length < 500) return result;
  }
}

// Grava só a diferença; nada é apagado sem ter existido na última sincronização.
export async function saveAccount(db: SupabaseClient, userId: string, base: AccountData, next: AccountData, library: Library) {
  const before = new Map(base.playlists.map(p => [p.id, signature(p)]));
  const changed = next.playlists.filter(p => before.get(p.id) !== signature(p)).map(p => ({
    id: p.id, user_id: userId, name: p.name, description: p.description, updated_at: new Date().toISOString(),
    tracks: p.trackIds.map(id => {
      const t = library.tracks.find(x => x.id === id);
      return t ? { id, title: t.title, artist: t.artist, album: t.album, duration: t.duration } : { id };
    }),
  }));
  if (changed.length) { const { error } = await db.from("wave_playlists").upsert(changed); if (error) throw error; }
  const kept = new Set(next.playlists.map(p => p.id));
  const removed = base.playlists.filter(p => !kept.has(p.id)).map(p => p.id);
  if (removed.length) { const { error } = await db.from("wave_playlists").delete().eq("user_id", userId).in("id", removed); if (error) throw error; }
  for (const [type, field] of favoriteKinds) {
    const added = next[field].filter(id => !base[field].includes(id));
    const gone = base[field].filter(id => !next[field].includes(id));
    // Apaga antes de inserir para que uma nova tentativa não duplique linhas.
    const stale = [...gone, ...added];
    if (stale.length) { const { error } = await db.from("wave_favorites").delete().eq("user_id", userId).eq("item_type", type).in("item_id", stale); if (error) throw error; }
    if (added.length) {
      const rows = added.map(id => {
        const t = type === "track" ? library.tracks.find(x => x.id === id) : undefined;
        return { user_id: userId, item_type: type, item_id: id, metadata: t ? { title: t.title, artist: t.artist, album: t.album } : {} };
      });
      const { error } = await db.from("wave_favorites").insert(rows);
      if (error) throw error;
    }
  }
}
