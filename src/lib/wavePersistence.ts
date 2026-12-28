export type WaveProfile = { id: string; display_name: string | null; avatar_url: string | null; created_at?: string; updated_at?: string };
export type WavePlaylist = { id: string; user_id: string; name: string; description: string | null; tracks: unknown[]; created_at?: string; updated_at?: string };
export type WaveFavorite = { id: string; user_id: string; item_type: "track" | "album" | "artist"; item_id: string; metadata: Record<string, unknown>; created_at?: string };

/** Supply the application's configured REST base and session-aware fetch when available. */
export function createWavePersistence(restBase: string, request: typeof fetch) {
  async function call<T>(table: string, method: string, filters: Record<string, string>, body?: unknown, upsert = false): Promise<T> {
    const url = new URL(table, restBase.replace(/\/?$/, "/"));
    for (const [column, value] of Object.entries(filters)) url.searchParams.set(column, `eq.${value}`);
    const response = await request(url, {
      method,
      headers: { Accept: "application/json", "Content-Type": "application/json", Prefer: upsert ? "return=representation,resolution=merge-duplicates" : "return=representation" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    if (!response.ok) throw new Error("Não foi possível sincronizar os dados.");
    const text = await response.text();
    return (text ? JSON.parse(text) : null) as T;
  }
  return {
    async loadProfile(userId: string) {
      const rows = await call<WaveProfile[]>("wave_profiles", "GET", { id: userId });
      return rows[0] || null;
    },
    saveProfile(profile: Pick<WaveProfile, "id" | "display_name" | "avatar_url">) {
      return call<WaveProfile[]>("wave_profiles", "POST", {}, profile, true);
    },
    loadPlaylists(userId: string) { return call<WavePlaylist[]>("wave_playlists", "GET", { user_id: userId }); },
    savePlaylist(userId: string, playlist: Pick<WavePlaylist, "name" | "description" | "tracks"> & { id?: string }) {
      const { id, ...fields } = playlist;
      return call<WavePlaylist[]>("wave_playlists", id ? "PATCH" : "POST", id ? { id, user_id: userId } : {}, { ...fields, user_id: userId });
    },
    deletePlaylist(userId: string, id: string) { return call<WavePlaylist[]>("wave_playlists", "DELETE", { id, user_id: userId }); },
    loadFavorites(userId: string) { return call<WaveFavorite[]>("wave_favorites", "GET", { user_id: userId }); },
    addFavorite(userId: string, favorite: Pick<WaveFavorite, "item_type" | "item_id" | "metadata">) {
      return call<WaveFavorite[]>("wave_favorites", "POST", {}, { ...favorite, user_id: userId });
    },
    deleteFavorite(userId: string, id: string) { return call<WaveFavorite[]>("wave_favorites", "DELETE", { id, user_id: userId }); },
  };
}
