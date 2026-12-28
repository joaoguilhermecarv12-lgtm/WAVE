import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { loadLibrary, readAccountCache, saveAudio, saveLibrary, type CatalogSource } from "./storage";
import { useAuth } from "@/auth/AuthProvider";
import { emptyAccount } from "@/services/waveCloud";
import { useAccountSync } from "./useAccountSync";
import { art, emptyLibrary, uid, type Library, type Track } from "./types";

type LibraryContext = {
  library: Library;
  ready: boolean;
  loadError: string;
  update: (fn: (old: Library) => Library) => void;
  importAudio: (files: FileList | File[]) => Promise<void>;
  notify: (message: string) => void;
};
const Context = createContext<LibraryContext | null>(null);
export function useLibrary() {
  const value = useContext(Context);
  if (!value) throw new Error("LibraryProvider missing");
  return value;
}
export function LibraryProvider({ children, catalog }: { children: ReactNode; catalog?: CatalogSource }) {
  const [library, setLibrary] = useState<Library>(emptyLibrary);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");
  const saving = useRef<Promise<void>>(Promise.resolve());
  const userId = useAuth().user?.id;
  useEffect(() => {
    let active = true;
    loadLibrary().then(async device => {
      const data = userId ? { ...device, ...emptyAccount(), ...(await readAccountCache(userId))?.data } : device;
      if (active) { setLibrary(data); setReady(true); }
    }).catch(() => { if (active) {
      const error = "Não foi possível abrir a biblioteca local. Verifique o armazenamento do navegador.";
      setLoadError(error); setMessage(error);
    } });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!ready) return;
    saving.current = saving.current.catch(() => {}).then(() => saveLibrary({ ...library, tracks: library.tracks.filter(t => !t.id.startsWith("supabase:")) }, userId)).catch(() => {
      setMessage("Não foi possível salvar a biblioteca neste navegador.");
    });
  }, [library, ready]);
  useEffect(() => {
    if (!ready || !catalog) return;
    let active = true;
    const refresh = () => catalog.listTracks().then(tracks => {
      if (active) setLibrary(old => ({ ...old, tracks: [
        ...old.tracks.filter(t => !t.id.startsWith("supabase:")), ...tracks,
      ] }));
    }).catch(() => { if (active) setMessage("Não foi possível carregar o catálogo conectado."); });
    void refresh();
    window.addEventListener("wave-community-updated", refresh);
    return () => { active = false; window.removeEventListener("wave-community-updated", refresh); };
  }, [ready, catalog]);
  useAccountSync(userId, ready, library, setLibrary, setMessage);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 5000);
    return () => clearTimeout(timer);
  }, [message]);
  async function importAudio(files: FileList | File[]) {
    if (!ready) { setMessage("A biblioteca ainda não está disponível."); return; }
    const added: Track[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith("audio/") && !/\.(mp3|wav|ogg|flac|m4a|aac|opus)$/i.test(file.name)) continue;
      const id = uid();
      const name = file.name.replace(/\.[^.]+$/, "");
      const parts = name.split(" - ");
      try {
        await saveAudio(id, file);
        added.push({ id, title: parts.length > 1 ? parts.slice(1).join(" - ") : name,
          artist: parts.length > 1 ? parts[0] : "Artista desconhecido", album: "Importados",
          duration: 0, cover: art((library.tracks.length + added.length) % 6 + 1), addedAt: Date.now() });
      } catch { setMessage("Falha ao salvar um arquivo. Confira o espaço disponível."); }
    }
    if (added.length) {
      setLibrary(old => ({ ...old, tracks: [...added, ...old.tracks] }));
      setMessage(`${added.length} arquivo(s) adicionado(s) à biblioteca.`);
    } else setMessage("Nenhum arquivo de áudio compatível foi adicionado.");
  }
  return <Context.Provider value={{ library, ready, loadError, update: setLibrary, importAudio, notify: setMessage }}>
    {children}
    {message && <div className="wave-toast" role="status">{message}<button onClick={() => setMessage("")} aria-label="Fechar aviso">×</button></div>}
  </Context.Provider>;
}
