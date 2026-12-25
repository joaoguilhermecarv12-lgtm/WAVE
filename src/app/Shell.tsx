import { useEffect, useRef, useState } from "react";
import {
  AudioLines, ChevronLeft, ChevronRight, Clock3, Compass, Disc3, Home, LibraryBig,
  ListMusic, Menu, Mic2, Music2, PanelLeftClose, Radio, Search, UserRound, X,
} from "lucide-react";
import { AlbumsPage, ArtistsPage, ExplorePage, HomePage, LibraryPage, PlaylistsPage, RadioPage, RecentPage, SearchPage, TracksPage } from "./Pages";
import { DetailPage } from "./DetailPage";
import { PlayerBar } from "./PlayerBar";
import { go, usePath } from "./navigation";
import "./wave.css";

const primary = [
  { path: "/app", label: "Início", icon: Home },
  { path: "/explore", label: "Explorar", icon: Compass },
  { path: "/radio", label: "Rádio", icon: Radio },
  { path: "/search", label: "Pesquisa", icon: Search },
];
const collection = [
  { path: "/library", label: "Biblioteca", icon: LibraryBig },
  { path: "/recent", label: "Tocadas recentemente", icon: Clock3 },
  { path: "/artists", label: "Artistas", icon: Mic2 },
  { path: "/albums", label: "Álbuns", icon: Disc3 },
  { path: "/tracks", label: "Músicas", icon: Music2 },
  { path: "/playlists", label: "Playlists", icon: ListMusic },
];
export function Shell() {
  const path = usePath();
  const [collapsed, setCollapsed] = useState(false);
  const [menu, setMenu] = useState(false);
  const scroll = useRef<HTMLElement>(null);
  useEffect(() => { scroll.current?.scrollTo(0, 0); setMenu(false); }, [path]);
  const item = [...primary, ...collection].find(x => x.path === path);
  const label = item?.label || "Coleção";
  const pages: Record<string, JSX.Element> = {
    "/app": <HomePage />, "/explore": <ExplorePage />, "/radio": <RadioPage />, "/search": <SearchPage />,
    "/library": <LibraryPage />, "/recent": <RecentPage />, "/artists": <ArtistsPage />,
    "/albums": <AlbumsPage />, "/tracks": <TracksPage />, "/playlists": <PlaylistsPage />,
  };
  function links(items: typeof primary) {
    return items.map(({ path: target, label: text, icon: Icon }) => <button key={target}
      className={`nav-item ${path === target ? "active" : ""}`} title={collapsed ? text : undefined}
      aria-current={path === target ? "page" : undefined} onClick={() => { go(target); setMenu(false); }}>
      <Icon size={20} strokeWidth={1.8} /><span>{text}</span>
    </button>);
  }
  return <div className={`wave-app ${collapsed ? "sidebar-collapsed" : ""} ${menu ? "menu-open" : ""}`}>
    {menu && <button className="sidebar-scrim" aria-label="Fechar navegação" onClick={() => setMenu(false)} />}
    <aside className="wave-sidebar">
      <div className="side-brand"><button className="wave-brand" onClick={() => go("/app")} aria-label="Wave. Início"><span className="wave-logo"><AudioLines size={24} /></span><strong>Wave.</strong></button>
        <button className="collapse-button" aria-label={collapsed ? "Expandir menu" : "Recolher menu"} onClick={() => setCollapsed(!collapsed)}>{collapsed ? <ChevronRight size={18} /> : <PanelLeftClose size={18} />}</button>
        <button className="mobile-close" aria-label="Fechar menu" onClick={() => setMenu(false)}><X size={20} /></button>
      </div>
      <nav aria-label="Navegação principal"><div className="nav-group">{links(primary)}</div><div className="nav-divider" />
        <span className="side-caption">Sua coleção</span><div className="nav-group">{links(collection)}</div></nav>
      <button className="side-profile" onClick={() => window.location.assign("/login")} title="Tela de login">
        <span className="profile-icon"><UserRound size={20} /></span><span><strong>Wave. local</strong><small>Abrir login</small></span><ChevronRight size={16} />
      </button>
    </aside>
    <header className="wave-header">
      <div className="header-left"><button className="mobile-menu round-icon" aria-label="Abrir navegação" onClick={() => setMenu(true)}><Menu size={22} /></button>
        <button className="back-button" aria-label="Voltar" onClick={() => window.history.back()}><ChevronLeft size={19} /></button>
        <span className="header-label">{label}</span></div>
      <div className="header-right"><button className="header-search" onClick={() => go("/search")}><Search size={17} /><span>Pesquisar na biblioteca</span></button>
        <span className="header-status"><i /> Biblioteca local</span></div>
    </header>
    <main className="wave-main" ref={scroll} key="main">
      <div className="page-enter" key={path}>{pages[path] || <DetailPage path={path} />}</div>
    </main>
    <PlayerBar />
  </div>;
}
