import { useEffect, useState, type FormEvent } from "react";
import { Heart, ListMusic, LogIn, LogOut, Music2, Save, UserRound } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { useLibrary } from "./LibraryProvider";
import { supabase } from "@/lib/supabase";
import { loadProfile, saveProfile } from "@/services/waveCloud";
import { go } from "./navigation";

export function ProfilePage() {
  const { user, signOut } = useAuth();
  const { library, notify } = useLibrary();
  const [displayName, setDisplayName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [loadingProfile, setLoadingProfile] = useState(Boolean(user && supabase));
  const [saving, setSaving] = useState(false);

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

  const leave = () => void signOut().then(() => window.location.assign("/login"));
  const initial = (displayName || user?.email || "W").trim().charAt(0).toUpperCase();

  return (
    <div className="page-content profile-page">
      <div className="page-intro">
        <span className="eyebrow">Conta</span>
        <h1>Perfil</h1>
        <p>{user ? "Gerencie seu nome e acompanhe sua biblioteca." : "Você está usando o modo visitante neste aparelho."}</p>
      </div>

      <section className="profile-card liquid-glass">
        <div className="profile-header">
          <div className="profile-avatar">
            {avatarUrl ? <img src={avatarUrl} alt={displayName || "Avatar"} /> : <span>{user ? initial : <UserRound size={26} />}</span>}
          </div>
          <div className="profile-identity">
            <h2>{user ? (loadingProfile ? "Carregando…" : displayName || "Ouvinte Wave.") : "Modo visitante"}</h2>
            <p>{user ? user.email : "Os dados ficam salvos apenas localmente neste navegador."}</p>
          </div>
          <div className="profile-auth-action">
            {user ? (
              <button className="wave-secondary" onClick={leave}><LogOut size={15} /> Sair</button>
            ) : (
              <button className="wave-primary" onClick={() => window.location.assign("/login")}><LogIn size={15} /> Entrar / Criar conta</button>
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
          <button className="profile-stat" onClick={() => go("/tracks")}>
            <Music2 size={18} />
            <strong>{library.tracks.length}</strong>
            <span>Músicas</span>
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
      </section>
    </div>
  );
}
