import { useEffect, useState, type FormEvent } from "react";
import { Heart, ListMusic, LogIn, LogOut, Mic2, Music2, Save, UserRound, Users } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { useLibrary } from "./LibraryProvider";
import { supabase } from "@/lib/supabase";
import { loadProfile, saveProfile } from "@/services/waveCloud";
import { getTopTasteArtists } from "@/lib/tasteProfile";
import { Dialog } from "./Dialogs";
import { go } from "./navigation";

export function ProfilePage() {
  const { user, signOut } = useAuth();
  const { library, notify } = useLibrary();
  const [displayName, setDisplayName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [followingCount, setFollowingCount] = useState<number | null>(null);
  const [followersCount, setFollowersCount] = useState<number | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(Boolean(user && supabase));
  const [saving, setSaving] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const topArtists = getTopTasteArtists(user?.id, 6);

  useEffect(() => {
    if (!user || !supabase) {
      setDisplayName("");
      setAvatarUrl("");
      setLoadingProfile(false);
      return;
    }
    let active = true;
    setLoadingProfile(true);
    loadProfile(supabase, user.id)
      .then(profile => {
        if (!active) return;
        setDisplayName(profile?.display_name || user.user_metadata?.full_name || user.email?.split("@")[0] || "");
        setAvatarUrl(profile?.avatar_url || user.user_metadata?.avatar_url || "");
      })
      .catch(() => {
        if (!active) return;
        setDisplayName(user.user_metadata?.full_name || user.email?.split("@")[0] || "");
        setAvatarUrl(user.user_metadata?.avatar_url || "");
      })
      .finally(() => { if (active) setLoadingProfile(false); });

    void Promise.all([
      supabase.from("wave_follows").select("*", { count: "exact", head: true }).eq("follower_id", user.id),
      supabase.from("wave_follows").select("*", { count: "exact", head: true }).eq("following_id", user.id),
    ]).then(([out, inc]) => {
      if (!active) return;
      if (!out.error) setFollowingCount(out.count ?? 0);
      if (!inc.error) setFollowersCount(inc.count ?? 0);
    }).catch(() => {});

    return () => { active = false; };
  }, [user]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!user || !supabase) { notify("Entre em uma conta para salvar seu perfil."); return; }
    const nextName = displayName.trim();
    if (!nextName) { notify("Digite um nome para o perfil."); return; }
    setSaving(true);
    try {
      await saveProfile(supabase, user.id, { display_name: nextName });
      window.dispatchEvent(new CustomEvent("wave-profile-updated", { detail: { display_name: nextName } }));
      notify("Perfil atualizado.");
    } catch {
      notify("Não foi possível salvar o perfil agora.");
    } finally {
      setSaving(false);
    }
  }

  const leave = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
      window.location.assign("/login");
    } finally {
      setSigningOut(false);
    }
  };
  const initial = (displayName || user?.email || "W").trim().charAt(0).toUpperCase();

  return (
    <div className="page-content profile-page">
      <div className="page-intro">
        <span className="eyebrow">Conta</span>
        <h1>Perfil</h1>
        <p>{user ? "Gerencie seu nome, acompanhe seus artistas e conexões." : "Entre na sua conta para sincronizar seus dados."}</p>
      </div>

      <section className="profile-card liquid-glass">
        <div className="profile-header">
          <div className="profile-avatar">
            {avatarUrl ? <img src={avatarUrl} alt={displayName || "Avatar"} /> : <span>{user ? initial : <UserRound size={26} />}</span>}
          </div>
          <div className="profile-identity">
            <h2>{user ? (loadingProfile ? "Carregando…" : displayName || "Ouvinte Wave.") : "Desconectado"}</h2>
            <p>{user ? user.email : "Faça login para ver seu perfil."}</p>
          </div>
          <div className="profile-auth-action">
            {user ? (
              <button className="wave-secondary" onClick={() => setConfirmLogout(true)}><LogOut size={15} /> Sair</button>
            ) : (
              <button className="wave-primary" onClick={() => window.location.assign("/login")}><LogIn size={15} /> Entrar</button>
            )}
          </div>
        </div>

        <div className="profile-stats">
          <button className="profile-stat" onClick={() => go("/favorites")}>
            <Heart size={18} />
            <strong>{library.favorites.length}</strong>
            <span>Favoritos</span>
          </button>
          <button className="profile-stat" onClick={() => go("/playlists")}>
            <ListMusic size={18} />
            <strong>{library.playlists.length}</strong>
            <span>Playlists</span>
          </button>
          <button className="profile-stat" onClick={() => go("/friends")}>
            <Users size={18} />
            <strong>{followingCount !== null ? `${followingCount} / ${followersCount ?? 0}` : "—"}</strong>
            <span>Seguindo / Seg.</span>
          </button>
        </div>

        {user && (
          <form className="profile-form" onSubmit={handleSave}>
            <label>
              <span>Nome de exibição</span>
              <input
                type="text"
                maxLength={80}
                value={displayName}
                onChange={e => setDisplayName(e.target.value)}
                placeholder="Seu nome no Wave."
              />
            </label>
            <button className="wave-primary" type="submit" disabled={saving || loadingProfile}>
              <Save size={15} /> {saving ? "Salvando…" : "Salvar nome"}
            </button>
          </form>
        )}

        {topArtists.length > 0 && (
          <div className="profile-top-artists">
            <div className="playlist-section-head">
              <strong><Mic2 size={14} style={{ display: "inline", marginRight: 6 }} /> Artistas mais ouvidos</strong>
              <span className="muted">Seu perfil musical</span>
            </div>
            <div className="playlist-chips">
              {topArtists.map(artist => (
                <button key={artist} type="button" className="playlist-chip" onClick={() => go(`/search?q=${encodeURIComponent(artist)}`)}>
                  <Music2 size={12} /> {artist}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
      {confirmLogout && (
        <Dialog title="Encerrar sessão" onClose={() => { if (!signingOut) setConfirmLogout(false); }}>
          <p className="muted">Deseja mesmo sair da sua conta Wave. neste dispositivo?</p>
          <div className="hero-buttons" style={{ justifyContent: "flex-end", marginTop: 18 }}>
            <button type="button" className="wave-secondary" disabled={signingOut} onClick={() => setConfirmLogout(false)}>Cancelar</button>
            <button type="button" className="wave-primary" disabled={signingOut} onClick={() => void leave()}>{signingOut ? "Saindo…" : "Sair da conta"}</button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
