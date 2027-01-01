import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Check, ImagePlus, Plus, Trash2, X } from "lucide-react";
import { useLibrary } from "./LibraryProvider";
import { readImage } from "./storage";
import { useCatalogSearch } from "../services/musicApi";
import { toExternalTrack } from "../services/externalAudio";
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
  const [filter, setFilter] = useState("");
  const [stagedTracks, setStagedTracks] = useState<Map<string, Track>>(() => new Map());
  const catalog = useCatalogSearch(filter.trim().length >= 2 ? filter : "");
  const findTrack = (id: string) => stagedTracks.get(id) || library.tracks.find(t => t.id === id);
  function toggleCatalogTrack(track: Track) {
    if (ids.includes(track.id)) {
      setIds(ids.filter(x => x !== track.id));
      return;
    }
    setStagedTracks(prev => new Map(prev).set(track.id, track));
    setIds([...ids, track.id]);
  }
  function move(index: number, direction: number) {
    const next = [...ids];
    [next[index], next[index + direction]] = [next[index + direction], next[index]];
    setIds(next);
  }
  function save() {
    if (!name.trim()) return;
    const next: Playlist = { id: playlist?.id || uid(), name: name.trim(), description: description.trim(), cover, trackIds: ids };
    const newTracks = [...stagedTracks.values()].filter(t => ids.includes(t.id));
    update(old => {
      const existingIds = new Set(old.tracks.map(t => t.id));
      const mergedTracks = [...newTracks.filter(t => !existingIds.has(t.id)), ...old.tracks];
      return {
        ...old,
        tracks: mergedTracks,
        playlists: playlist ? old.playlists.map(p => p.id === next.id ? next : p) : [...old.playlists, next],
      };
    });
    notify("Playlist salva."); close();
  }
  const available = library.tracks.filter(t =>
    !ids.includes(t.id) && (!filter.trim() || `${t.title} ${t.artist}`.toLowerCase().includes(filter.trim().toLowerCase()))
  );
  const catalogTracks = catalog.data.tracks.map(toExternalTrack).filter(ct => !available.some(a => a.id === ct.id));
  return <Dialog title={playlist ? "Editar playlist" : "Nova playlist"} wide onClose={close}>
    <form className="dialog-form playlist-editor-glass" onSubmit={e => { e.preventDefault(); save(); }}>
      <div className="playlist-editor-hero">
        <div className="playlist-cover-preview" style={{ backgroundImage: `linear-gradient(145deg, #22d3ee33, #a855f733), url(${cover})` }}>
          <img src={cover} alt="Capa da playlist" />
        </div>
        <div className="playlist-hero-fields">
          <CoverField value={cover} onChange={setCover} />
          <label>Nome<input required maxLength={100} value={name} onChange={e => setName(e.target.value)} placeholder="Ex.: Noite em alta" /></label>
          <label>Descrição<textarea rows={2} value={description} onChange={e => setDescription(e.target.value)} placeholder="O clima dessa seleção…" /></label>
        </div>
      </div>

      <div className="playlist-section-head">
        <strong>Músicas selecionadas</strong>
        <span className="track-menu-badge">{ids.length} {ids.length === 1 ? "faixa" : "faixas"}</span>
      </div>
      {ids.length > 0 && (
        <div className="playlist-chips">
          {ids.map(id => {
            const t = findTrack(id);
            return (
              <span key={id} className="playlist-chip">
                {t?.title || "Faixa"}
                <button type="button" aria-label={`Remover ${t?.title || "faixa"}`} onClick={() => setIds(ids.filter(x => x !== id))}>
                  <X size={13} />
                </button>
              </span>
            );
          })}
        </div>
      )}

      <label>Buscar na biblioteca ou no catálogo
        <input type="search" value={filter} onChange={e => setFilter(e.target.value)} placeholder="Digite música ou artista…" />
      </label>
      <div className="edit-list playlist-picker-list">
        {available.slice(0, 8).map(t => (
          <div key={t.id}>
            <span><strong>{t.title}</strong><small className="muted"> · {t.artist}</small></span>
            <button type="button" className="aura-pill" onClick={() => setIds([...ids, t.id])}><Plus size={13} /> Adicionar</button>
          </div>
        ))}
        {catalog.state === "loading" && <p className="muted">Buscando no catálogo…</p>}
        {catalogTracks.slice(0, 8).map(t => {
          const added = ids.includes(t.id);
          return (
            <div key={t.id}>
              <span><strong>{t.title}</strong><small className="muted"> · {t.artist}</small></span>
              <button type="button" className={added ? "wave-primary" : "aura-pill"} onClick={() => toggleCatalogTrack(t)}>
                {added ? <><Check size={13} /> Adicionada</> : <><Plus size={13} /> Adicionar</>}
              </button>
            </div>
          );
        })}
        {!available.length && !catalogTracks.length && catalog.state !== "loading" && (
          <p className="muted">{filter.trim() ? "Nenhuma música encontrada." : "Digite para buscar no catálogo ou escolha da sua biblioteca."}</p>
        )}
      </div>

      {ids.length > 1 && (
        <div className="edit-list">
          {ids.map((id, i) => <div key={id}><span>{findTrack(id)?.title || "Faixa indisponível"}</span>
            <button type="button" disabled={!i} aria-label="Mover para cima" onClick={() => move(i, -1)}><ArrowUp size={16} /></button>
            <button type="button" disabled={i === ids.length - 1} aria-label="Mover para baixo" onClick={() => move(i, 1)}><ArrowDown size={16} /></button>
            <button type="button" aria-label="Remover faixa" onClick={() => setIds(ids.filter(x => x !== id))}><Trash2 size={16} /></button></div>)}
        </div>
      )}
      <button className="wave-primary" type="submit">{playlist ? "Salvar alterações" : "Criar playlist"}</button>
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
