import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { setGuest } from "./guest";
import { finishDesktopGoogle, startDesktopGoogle } from "./desktopOAuth";

export class EmailNotConfirmedError extends Error {
  constructor() {
    super("Seu e-mail ainda não foi confirmado. Digite o código de 6 dígitos enviado ou reenvie o código.");
    this.name = "EmailNotConfirmedError";
  }
}

export class EmailAlreadyRegisteredError extends Error {
  constructor() {
    super("Este e-mail já está em uso. Entre com sua senha ou use \"Continue with Google\".");
    this.name = "EmailAlreadyRegisteredError";
  }
}

type Auth = {
  user: User | null;
  session: Session | null;
  loading: boolean;
  recovering: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName: string) => Promise<{ needsConfirmation: boolean }>;
  verifySignupOtp: (email: string, token: string) => Promise<void>;
  resendConfirmation: (email: string) => Promise<void>;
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
      if (error) {
        if (/email not confirmed/i.test(error.message)) throw new EmailNotConfirmedError();
        if (/invalid login credentials/i.test(error.message)) {
          throw new Error("E-mail ou senha inválidos. Se você criou a conta com Google, clique em \"Continue with Google\" ou redefina sua senha.");
        }
        throw new Error("E-mail ou senha inválidos.");
      }
    },
    async signUp(email, password, displayName) {
      const name = displayName.trim();
      const { data, error } = await client().auth.signUp({
        email,
        password,
        options: {
          data: { name, full_name: name },
        },
      });
      if (error) {
        if (/already registered|already exists|user already/i.test(error.message)) {
          throw new EmailAlreadyRegisteredError();
        }
        if (/password/i.test(error.message)) {
          throw new Error("Use uma senha mais forte (mínimo de 6 caracteres).");
        }
        if (/rate limit|too many/i.test(error.message)) {
          throw new Error("Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.");
        }
        throw new Error("Não foi possível criar a conta. Tente novamente.");
      }
      // Quando a confirmação de e-mail está ativa, o Supabase retorna identities vazio para e-mails já cadastrados (ex.: via Google).
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        throw new EmailAlreadyRegisteredError();
      }
      return { needsConfirmation: !data.session };
    },
    async verifySignupOtp(email, token) {
      const code = token.replace(/\D/g, "").slice(0, 6);
      const { error } = await client().auth.verifyOtp({
        email,
        token: code,
        type: "signup",
      });
      if (error) {
        if (/expired/i.test(error.message)) {
          throw new Error("Código expirado. Toque em \"Reenviar código\" para receber um novo.");
        }
        throw new Error("Código inválido. Confira os 6 dígitos enviados para o seu e-mail.");
      }
    },
    async resendConfirmation(email) {
      const { error } = await client().auth.resend({
        type: "signup",
        email,
      });
      if (error) {
        if (/rate limit|too many/i.test(error.message)) {
          throw new Error("Aguarde alguns segundos antes de pedir outro código.");
        }
        throw new Error("Não foi possível reenviar o código agora. Tente novamente mais tarde.");
      }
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
