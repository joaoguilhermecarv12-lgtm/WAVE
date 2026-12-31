export type Track = {
  id: string;
  title: string;
  artist: string;
  album: string;
  postedBy?: string;
  year?: number;
  genre?: string;
  duration: number;
  cover: string;
  addedAt: number;
  preview?: boolean;
  youtubeId?: string;
  sourceType?: "local" | "deezer" | "supabase" | "youtube";
};
export type Playlist = {
  id: string;
  name: string;
  description: string;
  cover: string;
  trackIds: string[];
};
export type Library = {
  tracks: Track[];
  playlists: Playlist[];
  favorites: string[];
  savedAlbums: string[];
  followedArtists: string[];
  history: string[];
};
export const emptyLibrary: Library = {
  tracks: [], playlists: [], favorites: [], savedAlbums: [], followedArtists: [], history: [],
};
export const art = (n: number) => `/artwork/image_${((n - 1) % 6 + 6) % 6 + 1}.png`;
export const albumKey = (t: Pick<Track, "artist" | "album">) => JSON.stringify([t.artist, t.album]);
export const time = (n: number) => {
  const s = Math.max(0, Math.floor(Number.isFinite(n) ? n : 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
export const uid = () => crypto.randomUUID();
export const genres = ["Eletrônica", "Hip-hop", "Pagode", "Lo-Fi", "Rock", "Acústico"];
