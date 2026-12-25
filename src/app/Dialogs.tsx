import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ImagePlus, Trash2, X } from "lucide-react";
import { useLibrary } from "./LibraryProvider";
import { readImage } from "./storage";
import { art, genres, uid, type Playlist, type Track } from "./types";

export function Dialog({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    return () => { if (el?.open) el.close(); };
  }, []);
  return <dialog ref={ref} aria-labelledby={titleId} className={`wave-dialog liquid-glass ${wide ? "wide" : ""}`} onCancel={onClose}
    onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="dialog-inner"><div className="dialog-heading"><h2 id={titleId}>{title}</h2><button className="round-icon" aria-label="Fechar" onClick={onClose}><X size={19} /></button></div>{children}</div>
  </dialog>;
}
export function CoverField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { notify } = useLibrary();
  return <label className="cover-field"><img src={value} alt="Capa atual" /><span><ImagePlus size={18} /> Alterar capa</span>
    <input type="file" accept="image/*" hidden onChange={async e => {
      const file = e.target.files?.[0];
      if (file) {
        if (file.size > 5 * 1024 * 1024) { notify("Escolha uma imagem de até 5 MB."); return; }
        try { onChange(await readImage(file)); } catch { notify("Não foi possível ler a imagem."); }
      }
    }} />
  </label>;
}
export function PlaylistEditor({ playlist, initialTrack, close }: { playlist?: Playlist; initialTrack?: string; close: () => void }) {
  const { library, update, notify } = useLibrary();
  const [name, setName] = useState(playlist?.name || "");
  const [description, setDescription] = useState(playlist?.description || "");
  const [cover, setCover] = useState(playlist?.cover || art(6));
  const [ids, setIds] = useState(playlist?.trackIds || (initialTrack ? [initialTrack] : []));
  function move(index: number, direction: number) {
    const next = [...ids];
    [next[index], next[index + direction]] = [next[index + direction], next[index]];
    setIds(next);
  }
  function save() {
    if (!name.trim()) return;
    const next: Playlist = { id: playlist?.id || uid(), name: name.trim(), description: description.trim(), cover, trackIds: ids };
    update(old => ({ ...old, playlists: playlist ? old.playlists.map(p => p.id === next.id ? next : p) : [...old.playlists, next] }));
    notify("Playlist salva."); close();
  }
  return <Dialog title={playlist ? "Editar playlist" : "Nova playlist"} onClose={close}>
    <form className="dialog-form" onSubmit={e => { e.preventDefault(); save(); }}>
      <CoverField value={cover} onChange={setCover} />
      <label>Nome<input required maxLength={100} value={name} onChange={e => setName(e.target.value)} placeholder="Nome da playlist" /></label>
      <label>Descrição<textarea value={description} onChange={e => setDescription(e.target.value)} placeholder="Sobre esta playlist" /></label>
      <label>Adicionar música<select value="" onChange={e => { if (e.target.value) setIds([...ids, e.target.value]); }}>
        <option value="">Selecione uma faixa</option>{library.tracks.filter(t => !ids.includes(t.id)).map(t => <option key={t.id} value={t.id}>{t.title} · {t.artist}</option>)}
      </select></label>
      <div className="edit-list">{ids.map((id, i) => <div key={id}><span>{library.tracks.find(t => t.id === id)?.title || "Faixa indisponível"}</span>
        <button type="button" disabled={!i} aria-label="Mover para cima" onClick={() => move(i, -1)}><ArrowUp size={16} /></button>
        <button type="button" disabled={i === ids.length - 1} aria-label="Mover para baixo" onClick={() => move(i, 1)}><ArrowDown size={16} /></button>
        <button type="button" aria-label="Remover faixa" onClick={() => setIds(ids.filter(x => x !== id))}><Trash2 size={16} /></button></div>)}</div>
      <button className="wave-primary" type="submit">Salvar playlist</button>
    </form>
  </Dialog>;
}
export function TrackEditor({ track, close }: { track: Track; close: () => void }) {
  const { update, notify } = useLibrary();
  const [draft, setDraft] = useState(track);
  return <Dialog title="Editar música" onClose={close}><form className="dialog-form" onSubmit={e => {
    e.preventDefault();
    update(old => ({ ...old, tracks: old.tracks.map(t => t.id === draft.id ? { ...draft, title: draft.title.trim(), artist: draft.artist.trim(), album: draft.album.trim() } : t) }));
    notify("Música atualizada."); close();
  }}>
    <CoverField value={draft.cover} onChange={cover => setDraft({ ...draft, cover })} />
    {(["title", "artist", "album"] as const).map((key, i) => <label key={key}>{["Título", "Artista", "Álbum"][i]}
      <input required value={draft[key]} onChange={e => setDraft({ ...draft, [key]: e.target.value })} /></label>)}
    <label>Ano<input type="number" min="1000" max="9999" value={draft.year || ""} onChange={e => setDraft({ ...draft, year: Number(e.target.value) || undefined })} /></label>
    <label>Gênero<select value={draft.genre || ""} onChange={e => setDraft({ ...draft, genre: e.target.value })}>
      <option value="">Sem gênero</option>{genres.map(g => <option key={g}>{g}</option>)}
    </select></label>
    <button className="wave-primary">Salvar alterações</button>
  </form></Dialog>;
}
