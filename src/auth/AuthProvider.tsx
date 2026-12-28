import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { setGuest } from "./guest";
import { finishDesktopGoogle, startDesktopGoogle } from "./desktopOAuth";

type Auth = {
  user: User | null;
  session: Session | null;
  loading: boolean;
  recovering: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string) => Promise<{ needsConfirmation: boolean }>;
  signInWithGoogle: () => Promise<string | void>;
  resetPassword: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  signOut: () => Promise<void>;
};
const Context = createContext<Auth | null>(null);
export function useAuth() {
  const value = useContext(Context);
  if (!value) throw new Error("AuthProvider missing");
  return value;
}
function client() {
  if (!supabase) throw new Error("Login indisponível: Supabase não configurado.");
  return supabase;
}
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [recovering, setRecovering] = useState(false);
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const apply = (next: Session | null) => {
      if (!active) return;
      if (next) setGuest(false);
      setSession(next); setLoading(false);
    };
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      apply(next);
    });
    supabase.auth.getSession().then(({ data }) => apply(data.session)).catch(() => apply(null));
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);
  useEffect(() => window.waveDesktop?.onOAuthCallback(url => {
    finishDesktopGoogle(url).then(done => { if (done) window.location.assign("/app"); })
      .catch(() => window.alert("Não foi possível concluir o login com Google."));
  }), []);
  const value: Auth = {
    session, user: session?.user ?? null, loading, recovering,
    async signIn(email, password) {
      const { error } = await client().auth.signInWithPassword({ email, password });
      if (error) throw new Error("E-mail ou senha inválidos, ou e-mail ainda não confirmado.");
    },
    async signUp(email, password) {
      const { data, error } = await client().auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/app` } });
      if (error) throw new Error("Não foi possível criar a conta. Use uma senha mais forte ou tente mais tarde.");
      return { needsConfirmation: !data.session };
    },
    async signInWithGoogle() {
      client();
      if (window.waveDesktop) {
        await startDesktopGoogle();
        return "Conclua o login no navegador.";
      }
      const { error } = await client().auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${window.location.origin}/app` } });
      if (error) throw new Error("Login com Google indisponível.");
    },
    async resetPassword(email) {
      const { error } = await client().auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/login` });
      if (error) throw new Error("Não foi possível enviar o e-mail. Tente mais tarde.");
    },
    async updatePassword(password) {
      const { error } = await client().auth.updateUser({ password });
      if (error) throw new Error("Não foi possível alterar a senha.");
      setRecovering(false);
    },
    async signOut() {
      if (supabase) await supabase.auth.signOut({ scope: "local" });
      setRecovering(false);
    },
  };
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
