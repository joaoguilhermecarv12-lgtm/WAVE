import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { supabase } from "@/lib/supabase";
import { emptyAccount, loadAccount, loadProfile, mergeAccount, pickAccount, saveAccount, saveProfile, type AccountData } from "@/services/waveCloud";
import { readAccountCache, writeAccountCache } from "./storage";
import type { Library } from "./types";

import { scopedKey } from "@/lib/userScope";
import { loadSettings, saveSettings } from "./settings";

export function useAccountSync(userId: string | undefined, ready: boolean, library: Library,
  setLibrary: Dispatch<SetStateAction<Library>>, notify: (message: string) => void) {
  const base = useRef<AccountData>(emptyAccount());
  const [synced, setSynced] = useState(false);
  const [retry, setRetry] = useState(0);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const latest = useRef(library);
  latest.current = library;

  useEffect(() => {
    if (!userId || !supabase || !ready || synced) return;
    let active = true;
    const db = supabase;
    (async () => {
      const cache = await readAccountCache(userId);
      const remote = await loadAccount(db, userId);
      if (!active) return;
      base.current = remote;
      setLibrary(old => ({ ...old, ...mergeAccount(cache?.base ?? emptyAccount(), pickAccount(old), remote) }));
      setSynced(true);
      // Carrega perfil, preferências, histórico de busca e afinidade musical do Supabase.
      loadProfile(db, userId).then(profile => {
        if (!profile) return saveProfile(db, userId, {});
        const p = profile as Record<string, unknown>;
        if (p.settings && typeof p.settings === "object" && Object.keys(p.settings as object).length) {
          saveSettings({ ...loadSettings(userId), ...(p.settings as Record<string, unknown>) }, userId);
        }
        if (p.taste_profile && typeof p.taste_profile === "object" && Object.keys(p.taste_profile as object).length) {
          try { localStorage.setItem(scopedKey(userId, "taste_profile"), JSON.stringify(p.taste_profile)); } catch {}
        }
        if (Array.isArray(p.search_history) && p.search_history.length) {
          try { localStorage.setItem(scopedKey(userId, "search_history"), JSON.stringify(p.search_history)); } catch {}
        }
      }).catch(() => {});
    })().catch(() => { if (active) notify("Não foi possível sincronizar sua conta. As alterações ficam neste aparelho."); });
    return () => { active = false; };
  }, [userId, ready, synced, retry]);

  useEffect(() => {
    const online = () => setRetry(n => n + 1);
    window.addEventListener("online", online);
    return () => window.removeEventListener("online", online);
  }, []);

  useEffect(() => {
    if (!userId || !ready) return;
    const data = pickAccount(library);
    void writeAccountCache(userId, { data, base: base.current }).catch(() => {});
    if (!synced || !supabase) return;
    const db = supabase;
    const timer = setTimeout(() => {
      queue.current = queue.current.then(async () => {
        const next = pickAccount(latest.current);
        if (JSON.stringify(next) === JSON.stringify(base.current)) return;
        await saveAccount(db, userId, base.current, next, latest.current);
        base.current = next;
        await writeAccountCache(userId, { data: pickAccount(latest.current), base: next });
      }).catch(() => notify("Falha ao salvar na conta. Tentaremos novamente."));
    }, 800);
    return () => clearTimeout(timer);
  }, [userId, ready, synced, retry, library.playlists, library.favorites, library.savedAlbums, library.followedArtists]);
}
