import { useEffect, useState } from "react";
import { Search, UserCheck, UserPlus, UserRound, Users } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { supabase } from "@/lib/supabase";
import { useLibrary } from "./LibraryProvider";

type ProfileRow = {
  id: string;
  username?: string | null;
  display_name?: string | null;
  avatar_url?: string | null;
};

export function FriendsPage() {
  const { user } = useAuth();
  const { notify } = useLibrary();
  const [tab, setTab] = useState<"discover" | "following" | "followers">("discover");
  const [query, setQuery] = useState("");
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [followerIds, setFollowerIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [needsSql, setNeedsSql] = useState(false);

  const loadFollows = async () => {
    if (!user || !supabase) return;
    const [out, inc] = await Promise.all([
      supabase.from("wave_follows").select("following_id").eq("follower_id", user.id),
      supabase.from("wave_follows").select("follower_id").eq("following_id", user.id),
    ]);
    if (out.error || inc.error) {
      setNeedsSql(true);
      return;
    }
    setNeedsSql(false);
    setFollowingIds(new Set((out.data || []).map(r => r.following_id)));
    setFollowerIds(new Set((inc.data || []).map(r => r.follower_id)));
  };

  useEffect(() => {
    void loadFollows();
  }, [user?.id]);

  useEffect(() => {
    if (!user || !supabase) return;
    let active = true;
    setLoading(true);
    const timer = window.setTimeout(async () => {
      if (!supabase) return;
      let req = supabase.from("wave_profiles").select("id,username,display_name,avatar_url").neq("id", user.id).limit(30);
      const clean = query.trim().replace(/^@/, "");
      if (clean) {
        req = req.or(`display_name.ilike.%${clean}%,username.ilike.%${clean}%`);
      }
      const { data, error } = await req;
      if (!active) return;
      if (error) setNeedsSql(true);
      else setProfiles(data || []);
      setLoading(false);
    }, 280);
    return () => { active = false; window.clearTimeout(timer); };
  }, [user?.id, query]);

  const toggleFollow = async (targetId: string) => {
    if (!user || !supabase) return;
    const isFollowing = followingIds.has(targetId);
    if (isFollowing) {
      const { error } = await supabase.from("wave_follows").delete().eq("follower_id", user.id).eq("following_id", targetId);
      if (error) { notify("Não foi possível deixar de seguir."); return; }
      setFollowingIds(prev => { const next = new Set(prev); next.delete(targetId); return next; });
      notify("Você deixou de seguir este perfil.");
    } else {
      const { error } = await supabase.from("wave_follows").insert({ follower_id: user.id, following_id: targetId });
      if (error) { notify("Não foi possível seguir este perfil."); return; }
      setFollowingIds(prev => new Set(prev).add(targetId));
      notify("Seguindo agora!");
    }
  };

  const visible = tab === "discover"
    ? profiles
    : tab === "following"
    ? profiles.filter(p => followingIds.has(p.id))
    : profiles.filter(p => followerIds.has(p.id));

  return (
    <div className="page-content">
      <div className="page-intro">
        <span className="eyebrow">Comunidade</span>
        <h1>Amigos</h1>
        <p>Encontre pessoas pelo nome ou @username para seguir.</p>
      </div>

      {needsSql && (
        <div className="empty-state">
          <strong>Configuração pendente no Supabase</strong>
          <p>Execute o arquivo <code>supabase/rls_isolation.sql</code> no SQL Editor do Supabase para ativar a tabela de amigos e perfis públicos.</p>
        </div>
      )}

      <div className="search-field-glass" style={{ maxWidth: 520, margin: 0 }}>
        <Search size={18} aria-hidden="true" />
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Buscar por nome ou @username"
          aria-label="Buscar amigos"
        />
      </div>

      <div className="tabs">
        <button className={tab === "discover" ? "active" : ""} onClick={() => setTab("discover")}><Users size={14} /> Descobrir</button>
        <button className={tab === "following" ? "active" : ""} onClick={() => setTab("following")}>Seguindo ({followingIds.size})</button>
        <button className={tab === "followers" ? "active" : ""} onClick={() => setTab("followers")}>Seguidores ({followerIds.size})</button>
      </div>

      {loading ? (
        <p className="muted">Carregando perfis…</p>
      ) : visible.length === 0 ? (
        <div className="empty-state">
          <strong>Nenhum perfil encontrado</strong>
          <p>{tab === "discover" ? "Tente outro nome ou @username." : "Quando houver conexões, elas aparecerão aqui."}</p>
        </div>
      ) : (
        <div className="community-list">
          {visible.map(p => {
            const isFollowing = followingIds.has(p.id);
            const label = p.display_name || p.username || "Ouvinte Wave.";
            return (
              <div className="community-row" key={p.id}>
                <span className="aura-mark" style={{ overflow: "hidden" }}>
                  {p.avatar_url ? <img src={p.avatar_url} alt={label} style={{ width: "100%", height: "100%", borderRadius: "50%" }} /> : <UserRound size={16} />}
                </span>
                <span>
                  <strong>{label}</strong>
                  <small>{p.username ? `@${p.username}` : "Perfil Wave."}</small>
                </span>
                <button
                  type="button"
                  className={isFollowing ? "wave-secondary" : "wave-primary"}
                  onClick={() => void toggleFollow(p.id)}
                >
                  {isFollowing ? <><UserCheck size={14} /> Seguindo</> : <><UserPlus size={14} /> Seguir</>}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
