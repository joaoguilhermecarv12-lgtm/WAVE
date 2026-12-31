import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  AudioLines, Clock3, Compass, Disc3, Expand, Heart, Home, LibraryBig, ListMusic,
  ListVideo, LogOut, Mic2, Music2, Plus, Radio, Search, Settings, UserRound, Users,
} from "lucide-react";
import { AlbumsPage, ArtistsPage, ExplorePage, HomePage, LibraryPage, PlaylistsPage, RadioPage, RecentPage, SearchPage, TracksPage } from "./Pages";
import { ProfilePage } from "./ProfilePage";
import { SettingsPage } from "./SettingsPage";
import { FriendsPage } from "./FriendsPage";
import { DetailPage } from "./DetailPage";
import { PlayerBar, QueueDialog } from "./PlayerBar";
import { useLibrary } from "./LibraryProvider";
import { usePlayer } from "./PlayerProvider";
import { useUI } from "./UIProvider";
import { CatalogDetailPage, CatalogSearchBox } from "./CatalogUI";
import { detailPath, go, usePath } from "./navigation";
import { useAuth } from "@/auth/AuthProvider";
import "@fontsource/inter/latin-400.css";
import "@fontsource/inter/latin-500.css";
import "@fontsource/inter/latin-600.css";
import "@fontsource/inter/latin-700.css";
import "./wave.css";
import "./catalog.css";
import "./search-experience.css";

const main = [
  { path: "/app", label: "Início", icon: Home },
  { path: "/explore", label: "Explorar", icon: Compass },
  { path: "/search", label: "Pesquisar", icon: Search },
  { path: "/library", label: "Biblioteca", icon: LibraryBig },
];
const collection = [
  { path: "/favorites", label: "Favoritos", icon: Heart },
  { path: "/recent", label: "Histórico", icon: Clock3 },
  { path: "/artists", label: "Artistas", icon: Mic2 },
  { path: "/saved-albums", label: "Álbuns salvos", icon: Disc3 },
];
function activeTab(path: string) {
  if (path === "/app") return 0;
  if (path === "/explore" || path === "/radio" || path.startsWith("/genre/")) return 1;
  if (path === "/search") return 2;
  return 3;
}
function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";
}
export function Shell() {
  const path = usePath();
  const [queueOpen, setQueueOpen] = useState(false);
  const [updateReady, setUpdateReady] = useState<string | null>(null);
  const { library } = useLibrary();
  const player = usePlayer();
  const ui = useUI();
  const { user, signOut } = useAuth();
  const leave = () => void signOut().then(() => window.location.assign("/login"));
  useEffect(() => window.waveDesktop?.onUpdateStatus?.(payload => {
    if (payload.status === "downloaded") setUpdateReady(payload.version || "nova");
  }), []);
  const scroll = useRef<HTMLElement>(null);
  const tab = activeTab(path);
  useEffect(() => { scroll.current?.scrollTo(0, 0); }, [path]);
  useEffect(() => {
    let active: HTMLElement | null = null;
    let frame = 0, x = 0, y = 0;
    const clear = () => { active?.style.removeProperty("--mx"); active?.style.removeProperty("--my"); active = null; };
    const update = () => {
      frame = 0;
      if (!active) return;
      const r = active.getBoundingClientRect();
      active.style.setProperty("--mx", `${x - r.left}px`);
      active.style.setProperty("--my", `${y - r.top}px`);
    };
    const move = (e: MouseEvent) => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const next = e.target instanceof Element ? e.target.closest<HTMLElement>(".wave-root .liquid-glass") : null;
      if (next !== active) { clear(); active = next; }
      x = e.clientX; y = e.clientY;
      if (active && !frame) frame = requestAnimationFrame(update);
    };
    document.addEventListener("mousemove", move, { passive: true });
    document.documentElement.addEventListener("mouseleave", clear);
    return () => {
      document.removeEventListener("mousemove", move);
      document.documentElement.removeEventListener("mouseleave", clear);
      if (frame) cancelAnimationFrame(frame);
      clear();
    };
  }, []);
  const pages: Record<string, JSX.Element> = {
    "/app": <HomePage />, "/explore": <ExplorePage />, "/radio": <RadioPage />,
    "/search": <SearchPage />, "/library": <LibraryPage />, "/favorites": <LibraryPage initialTab="Favoritas" />,
    "/saved-albums": <LibraryPage initialTab="Álbuns" />, "/recent": <RecentPage />,
    "/artists": <ArtistsPage />, "/albums": <AlbumsPage />, "/tracks": <TracksPage />, "/playlists": <PlaylistsPage />,
    "/profile": <ProfilePage />, "/settings": <SettingsPage />, "/friends": <FriendsPage />,
  };
  function links(items: typeof main) {
    return items.filter(item => item.path !== "/search").map(({ path: target, label, icon: Icon }) => <button key={target}
      className={`nav-item ${path === target ? "active" : ""}`} aria-current={path === target ? "page" : undefined}
      onClick={() => { go(target); if (target === "/search") requestAnimationFrame(() => document.querySelector<HTMLInputElement>(".search-field-glass input")?.focus()); }}><Icon size={17} /><span>{label}</span></button>);
  }
  const title = path === "/profile" ? "Perfil" : path === "/settings" ? "Configurações" : path === "/friends" ? "Amigos" : [...main, ...collection].find(i => i.path === path)?.label || "Coleção";
  return <div className="wave-app aura-shell">
    <aside className="wave-sidebar liquid-glass">
      <div className="aura-brand"><span className="aura-mark"><AudioLines size={20} /></span><strong>Wave.</strong><small>HI-RES</small></div>
      <nav className="sidebar-scroll" aria-label="Navegação principal">
        <div className="nav-group">{links(main)}</div>
        <div className="nav-divider" /><span className="side-caption">Sua coleção</span>
        <div className="nav-group">{links(collection)}</div>
        <div className="nav-divider" /><span className="side-caption">Playlists</span>
        <div className="nav-group">{library.playlists.map(p => <button key={p.id}
          className={`nav-item playlist-nav ${path === detailPath("playlist", p.id) ? "active" : ""}`}
          onClick={() => go(detailPath("playlist", p.id))}><ListMusic size={16} /><span>{p.name}</span><small>{p.trackIds.length}</small></button>)}
          <button className="nav-item" onClick={() => ui.playlist()}><Plus size={16} /><span>Nova playlist</span></button>
        </div>
        <div className="nav-divider" /><span className="side-caption">Mais</span>
        <button className="nav-item" onClick={() => go("/radio")}><Radio size={16} />Rádio</button>
        <button className="nav-item" onClick={() => go("/tracks")}><Music2 size={16} />Músicas</button>
        <button className={`nav-item ${path === "/friends" ? "active" : ""}`} onClick={() => go("/friends")}><Users size={16} />Amigos</button>
        <button className={`nav-item ${path === "/profile" ? "active" : ""}`} onClick={() => go("/profile")}><UserRound size={16} />Perfil</button>
        <button className={`nav-item ${path === "/settings" ? "active" : ""}`} onClick={() => go("/settings")}><Settings size={16} />Configurações</button>
        {user && <button className="nav-item" onClick={leave}><LogOut size={16} />Sair</button>}
      </nav>
      <button className="side-profile" onClick={() => go("/profile")}>
        <span className="aura-mark">{(user?.email?.[0] || "W").toUpperCase()}</span><span><strong>{user ? (user.user_metadata?.full_name || user.email?.split("@")[0] || "Conta Wave.") : "Modo visitante"}</strong><small>{user ? "Ver perfil" : "Biblioteca local"}</small></span>
      </button>
    </aside>
    <header className={`aura-header ${path === "/app" ? "home-header" : ""}`}>
      <div><span className="header-kicker">{path === "/app" ? `${greeting()} · Curadoria Wave.` : "Wave. · Sua música"}</span>
        <h1>{title}</h1></div>
      {path !== "/search" && <CatalogSearchBox />}
      <div className="header-actions">
        <button className="aura-pill" aria-label="Adicionar música" onClick={ui.community}><Plus size={15} /> <span>Adicionar música</span></button>
        <button className="aura-pill" onClick={() => player.setExpanded(true)}><Expand size={15} /> <span>Player imersivo</span></button>
        <button className="aura-pill" onClick={() => setQueueOpen(true)}><ListVideo size={16} /> <span>Fila</span></button>
      </div>
      <div className="mobile-brand"><button className="mobile-add-track" aria-label="Adicionar música" onClick={ui.community}><Plus size={16} /> Adicionar</button><button className="mobile-add-track" aria-label="Abrir perfil" onClick={() => go("/profile")}><UserRound size={14} /></button>{user && <button className="mobile-add-track" aria-label="Sair da conta" onClick={leave}><LogOut size={14} /></button>}<span className="aura-mark">W</span></div>
    </header>
    <main className={`wave-main ${path === "/app" ? "wave-main--home" : ""}`} ref={scroll}>
      <div className="page-enter" key={path}>{pages[path] || (path.startsWith("/catalog/") ? <CatalogDetailPage path={path} /> : <DetailPage path={path} />)}</div>
    </main>
    <PlayerBar />
    {updateReady && (
      <div className="wave-toast liquid-glass" role="status">
        <span>Atualização v{updateReady} pronta!</span>
        <button className="wave-primary" onClick={() => void window.waveDesktop?.quitAndInstall?.()}>Reiniciar e atualizar</button>
        <button onClick={() => setUpdateReady(null)} aria-label="Fechar aviso">×</button>
      </div>
    )}
    {queueOpen && <QueueDialog close={() => setQueueOpen(false)} />}
    <nav className="aura-tabbar liquid-glass" aria-label="Navegação móvel" style={{ "--tab-index": tab } as CSSProperties}>
      <span className="tab-lens" aria-hidden="true" />
      {main.map(({ path: target, label, icon: Icon }, i) => <button key={target} className={tab === i ? "selected" : ""}
        aria-current={tab === i ? "page" : undefined} onClick={() => go(target)}><Icon size={19} /><span>{label}</span></button>)}
    </nav>
  </div>;
}
