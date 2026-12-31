import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import {
  Download, Heart, ListEnd, ListPlus, MoreHorizontal, Pencil, Plus, Share2, Trash2, UserRound, X,
} from "lucide-react";
import { useLibrary } from "./LibraryProvider";
import { usePlayer } from "./PlayerProvider";
import { useUI } from "./UIProvider";
import { useAuth } from "@/auth/AuthProvider";
import { recordTasteSignal } from "@/lib/tasteProfile";
import { downloadTrackOffline, isDownloaded, removeDownload } from "@/lib/downloads";
import { detailPath, go } from "./navigation";
import type { Track } from "./types";

type TrackMenuProps = {
  track: Track;
  isLocal?: boolean;
  className?: string;
  onBeforeOpen?: () => void;
  onRemoveHistory?: () => void;
};

export function TrackMenuButton({ track, isLocal = false, className = "", onBeforeOpen, onRemoveHistory }: TrackMenuProps) {
  const { library, update, notify } = useLibrary();
  const { user } = useAuth();
  const player = usePlayer();
  const ui = useUI();
  const [open, setOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const favorite = library.favorites.includes(track.id);

  useEffect(() => {
    if (!open) return;
    const mq = window.matchMedia("(max-width: 760px)");
    setIsMobile(mq.matches);
    const onResize = () => setIsMobile(mq.matches);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const onScroll = () => { if (!mq.matches) setOpen(false); };
    mq.addEventListener("change", onResize);
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      mq.removeEventListener("change", onResize);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (!open || isMobile || !triggerRef.current || !menuRef.current) return;
    const anchor = triggerRef.current.getBoundingClientRect();
    const menu = menuRef.current.getBoundingClientRect();
    const pad = 12;
    let left = anchor.right - menu.width;
    if (left < pad) left = pad;
    if (left + menu.width > window.innerWidth - pad) left = Math.max(pad, window.innerWidth - menu.width - pad);
    let top = anchor.bottom + 6;
    if (top + menu.height > window.innerHeight - pad) {
      top = Math.max(pad, anchor.top - menu.height - 6);
    }
    setPos({ top, left });
  }, [open, isMobile]);

  const stop = (e: MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
  };

  const toggle = (e: MouseEvent) => {
    stop(e);
    if (!open) {
      onBeforeOpen?.();
      setIsMobile(window.matchMedia("(max-width: 760px)").matches);
    }
    setOpen(v => !v);
  };

  const run = (action: () => void) => (e: MouseEvent) => {
    stop(e);
    setOpen(false);
    action();
  };

  const ensureInLibrary = (old: typeof library) =>
    old.tracks.some(t => t.id === track.id) ? old.tracks : [track, ...old.tracks];

  const toggleFavorite = () => {
    if (!favorite) recordTasteSignal(user?.id, "favorite", { artist: track.artist, genre: track.genre });
    update(old => ({
      ...old,
      tracks: favorite ? old.tracks : ensureInLibrary(old),
      favorites: favorite ? old.favorites.filter(id => id !== track.id) : [...old.favorites, track.id],
    }));
    notify(favorite ? "Removido dos favoritos." : "Adicionado aos favoritos.");
  };

  const shareTrack = () => {
    const shareUrl = track.id.startsWith("youtube:")
      ? `https://www.youtube.com/watch?v=${track.id.slice(8)}`
      : `${window.location.origin}/search?q=${encodeURIComponent(`${track.title} ${track.artist}`)}`;
    const text = `${track.title} — ${track.artist}`;
    if (typeof navigator.share === "function" && isMobile) {
      void navigator.share({ title: track.title, text, url: shareUrl }).catch(() => {});
      return;
    }
    void navigator.clipboard?.writeText(`${text}\n${shareUrl}`)
      .then(() => notify("Link copiado."))
      .catch(() => notify("Não foi possível copiar o link."));
  };

  const goToArtist = () => {
    if (isLocal && track.artist) go(detailPath("artist", track.artist));
    else go(`/search?q=${encodeURIComponent(track.artist || track.title)}`);
  };

  const menuContent = (
    <>
      {isMobile && (
        <div className="track-menu-header">
          <div className="track-menu-preview">
            {track.cover && <img src={track.cover} alt="" />}
            <span><strong>{track.title}</strong><small>{track.artist}</small></span>
          </div>
          <button type="button" className="round-icon" aria-label="Fechar menu" onClick={run(() => {})}>
            <X size={18} />
          </button>
        </div>
      )}
      <button type="button" className="track-menu-item" onClick={run(() => player.playNext(track))}>
        <ListEnd size={16} /><span>Tocar em seguida</span>
      </button>
      <button type="button" className="track-menu-item" onClick={run(() => player.enqueueTrack(track))}>
        <ListPlus size={16} /><span>Adicionar à fila</span>
      </button>
      <button type="button" className="track-menu-item" onClick={run(toggleFavorite)}>
        <Heart size={16} fill={favorite ? "currentColor" : "none"} className={favorite ? "is-on" : ""} />
        <span>{favorite ? "Remover dos favoritos" : "Favoritar"}</span>
      </button>
      <button type="button" className="track-menu-item" onClick={run(() => {
        update(old => ({ ...old, tracks: ensureInLibrary(old) }));
        ui.addToPlaylist(track.id);
      })}>
        <Plus size={16} /><span>Adicionar à playlist</span>
      </button>
      {isLocal && (
        <button type="button" className="track-menu-item" onClick={run(() => ui.editTrack(track))}>
          <Pencil size={16} /><span>Editar informações</span>
        </button>
      )}
      <button type="button" className="track-menu-item" onClick={run(goToArtist)}>
        <UserRound size={16} /><span>Ir para o artista</span>
      </button>
      <button type="button" className="track-menu-item" onClick={run(() => {
        if (isDownloaded(user?.id, track.id)) {
          void removeDownload(user?.id, track.id).then(() => notify("Download removido."));
        } else {
          notify("Verificando download offline…");
          void downloadTrackOffline(user?.id, track).then(res => {
            notify(res.ok ? `"${track.title}" salva para ouvir offline.` : (res.reason || "Download indisponível."));
          });
        }
      })}>
        <Download size={16} /><span>{isDownloaded(user?.id, track.id) ? "Remover download" : "Baixar offline"}</span>
      </button>
      <button type="button" className="track-menu-item" onClick={run(shareTrack)}>
        <Share2 size={16} /><span>Copiar link / Compartilhar</span>
      </button>
      {onRemoveHistory && (
        <button type="button" className="track-menu-item" onClick={run(onRemoveHistory)}>
          <Trash2 size={16} /><span>Remover do histórico</span>
        </button>
      )}
    </>
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`track-menu-trigger round-icon ${className}`}
        aria-label={`Ações de ${track.title}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onMouseDown={e => e.stopPropagation()}
        onClick={toggle}
      >
        <MoreHorizontal size={18} />
      </button>
      {open && createPortal(
        <div
          className={`track-menu-overlay ${isMobile ? "is-sheet" : ""}`}
          onMouseDown={e => { e.stopPropagation(); if (e.target === e.currentTarget) setOpen(false); }}
          onClick={e => { e.stopPropagation(); if (e.target === e.currentTarget) setOpen(false); }}
        >
          <div
            ref={menuRef}
            role="menu"
            className={`track-menu-panel liquid-glass ${isMobile ? "track-menu-sheet" : "track-menu-popover"}`}
            style={isMobile ? undefined : { top: `${pos.top}px`, left: `${pos.left}px` }}
          >
            {menuContent}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
