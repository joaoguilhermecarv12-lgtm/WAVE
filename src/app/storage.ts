import { emptyLibrary, type Library, type Track } from "./types";

// A catalog adapter can provide authorized audio sources using this interface.
export interface AudioSource {
  getAudio(id: string): Promise<Blob>;
}
export interface CatalogSource extends AudioSource {
  listTracks(): Promise<Track[]>;
}

let database: Promise<IDBDatabase> | undefined;
function db() {
  if (!database) database = new Promise((resolve, reject) => {
    const request = indexedDB.open("wave-local-library", 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore("audio");
      request.result.createObjectStore("state");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => { database = undefined; reject(request.error); };
    request.onblocked = () => reject(new Error("Feche outras abas do Wave. e tente novamente."));
  });
  return database;
}
async function read<T>(store: string, key: string): Promise<T | undefined> {
  const connection = await db();
  return new Promise((resolve, reject) => {
    const req = connection.transaction(store, "readonly").objectStore(store).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}
async function write(store: string, key: string, value: unknown): Promise<void> {
  const connection = await db();
  return new Promise((resolve, reject) => {
    const tx = connection.transaction(store, "readwrite");
    tx.objectStore(store).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
export async function loadLibrary(): Promise<Library> {
  const saved = await read<Library>("state", "library");
  return saved ? { ...emptyLibrary, ...saved } : { ...emptyLibrary };
}
// Com conta, playlists e favoritos ficam em uma chave própria; os do visitante não mudam.
type AccountCache = { data: Pick<Library, "playlists" | "favorites" | "savedAlbums" | "followedArtists">; base: AccountCache["data"] };
export const readAccountCache = (userId: string) => read<AccountCache>("state", `account:${userId}`);
export const writeAccountCache = (userId: string, cache: AccountCache) => write("state", `account:${userId}`, cache);
export async function saveLibrary(library: Library, userId?: string) {
  if (!userId) return write("state", "library", library);
  const device = await loadLibrary();
  return write("state", "library", { ...device, tracks: library.tracks, history: library.history });
}
export const saveAudio = (id: string, blob: Blob) => write("audio", id, blob);
export async function deleteAudio(id: string): Promise<void> {
  const connection = await db();
  return new Promise((resolve, reject) => {
    const tx = connection.transaction("audio", "readwrite");
    tx.objectStore("audio").delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
export const localAudio: AudioSource = {
  async getAudio(id) {
    const blob = await read<Blob>("audio", id);
    if (!blob) throw new Error("O arquivo de áudio não está disponível neste navegador.");
    return blob;
  },
};
export function readImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
