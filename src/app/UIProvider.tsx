import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { Dialog, PlaylistEditor, TrackEditor } from "./Dialogs";
import { CommunityDialog } from "./CommunityDialog";
import { useLibrary } from "./LibraryProvider";
import type { Playlist, Track } from "./types";

type Modal = { kind: "community" } | { kind: "playlist"; playlist?: Playlist; track?: string } | { kind: "track"; track: Track } | { kind: "add"; track: string } | null;
type UI = { community: () => void; importFiles: () => void; playlist: (p?: Playlist, track?: string) => void; editTrack: (t: Track) => void; addToPlaylist: (id: string) => void };
const Context = createContext<UI | null>(null);
export function useUI() {
  const value = useContext(Context);
  if (!value) throw new Error("UIProvider missing");
  return value;
}
export function UIProvider({ children }: { children: ReactNode }) {
  const { library, update, importAudio, notify } = useLibrary();
  const file = useRef<HTMLInputElement>(null);
  const [modal, setModal] = useState<Modal>(null);
  const close = () => setModal(null);
  const ui: UI = {
    community: () => setModal({ kind: "community" }),
    importFiles: () => file.current?.click(),
    playlist: (playlist, track) => setModal({ kind: "playlist", playlist, track }),
    editTrack: track => setModal({ kind: "track", track }),
    addToPlaylist: track => setModal({ kind: "add", track }),
  };
  return <Context.Provider value={ui}>
    <input ref={file} type="file" accept="audio/*,.flac,.m4a,.opus" multiple hidden onChange={e => {
      if (e.target.files) void importAudio(Array.from(e.target.files));
      e.target.value = "";
    }} />
    {children}
    {modal?.kind === "community" && <CommunityDialog close={close} />}
    {modal?.kind === "playlist" && <PlaylistEditor key={modal.playlist?.id || "new"} playlist={modal.playlist} initialTrack={modal.track} close={close} />}
    {modal?.kind === "track" && <TrackEditor track={modal.track} close={close} />}
    {modal?.kind === "add" && <Dialog title="Adicionar à playlist" onClose={close}>
      <div className="choose-list">{library.playlists.map(p => <button key={p.id} onClick={() => {
        update(old => ({ ...old, playlists: old.playlists.map(x => x.id === p.id ? { ...x, trackIds: [...new Set([...x.trackIds, modal.track])] } : x) }));
        notify("Música adicionada à playlist."); close();
      }}><img src={p.cover} alt="" />{p.name}</button>)}
        <button className="wave-primary" onClick={() => ui.playlist(undefined, modal.track)}>Criar nova playlist</button>
      </div>
    </Dialog>}
  </Context.Provider>;
}
