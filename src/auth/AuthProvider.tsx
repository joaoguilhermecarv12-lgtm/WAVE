import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { setGuest } from "./guest";
import { finishDesktopGoogle, startDesktopGoogle } from "./desktopOAuth";

const PENDING_OTP_KEY = "wave_pending_otp_email";

export function getPendingOtpEmail(): string {
  try { return localStorage.getItem(PENDING_OTP_KEY) || ""; } catch { return ""; }
}
export function setPendingOtpEmail(email: string) {
  try {
    const clean = email.trim();
    if (clean) localStorage.setItem(PENDING_OTP_KEY, clean);
    else localStorage.removeItem(PENDING_OTP_KEY);
  } catch { /* armazenamento indisponível */ }
}
export function clearPendingOtpEmail() {
  setPendingOtpEmail("");
}

function isConfirmedSession(next: Session | null): boolean {
  if (!next?.user) return false;
  const provider = next.user.app_metadata?.provider;
  if (provider && provider !== "email") return true;
  return Boolean(next.user.email_confirmed_at);
}

export class EmailNotConfirmedError extends Error {
  constructor() {
    super("Seu e-mail ainda não foi confirmado. Digite o código de 6 dígitos enviado ou reenvie o código.");
    this.name = "EmailNotConfirmedError";
  }
}

export class EmailPendingOtpError extends Error {
  email: string;
  constructor(email: string, message = "Esse e-mail ainda não foi confirmado. Reenviamos um novo código para você finalizar o cadastro.") {
    super(message);
    this.name = "EmailPendingOtpError";
    this.email = email;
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
      if (next && !isConfirmedSession(next)) {
        if (next.user.email) setPendingOtpEmail(next.user.email);
        setSession(null);
        setLoading(false);
        return;
      }
      if (next) {
        clearPendingOtpEmail();
        setGuest(false);
      }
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
      const cleanEmail = email.trim();
      const { data, error } = await client().auth.signInWithPassword({ email: cleanEmail, password });
      if (error) {
        if (/email not confirmed/i.test(error.message)) {
          setPendingOtpEmail(cleanEmail);
          await client().auth.resend({ type: "signup", email: cleanEmail }).catch(() => {});
          throw new EmailPendingOtpError(cleanEmail);
        }
        if (/invalid login credentials/i.test(error.message)) {
          throw new Error("E-mail ou senha inválidos. Se você criou a conta com Google, clique em \"Continue with Google\" ou redefina sua senha.");
        }
        throw new Error("E-mail ou senha inválidos.");
      }
      if (data.session && !isConfirmedSession(data.session)) {
        await client().auth.signOut({ scope: "local" }).catch(() => {});
        setPendingOtpEmail(cleanEmail);
        await client().auth.resend({ type: "signup", email: cleanEmail }).catch(() => {});
        throw new EmailPendingOtpError(cleanEmail);
      }
      clearPendingOtpEmail();
    },
    async signUp(email, password, displayName) {
      const name = displayName.trim();
      const cleanEmail = email.trim();
      const handleExisting = async () => {
        const { error: resendErr } = await client().auth.resend({ type: "signup", email: cleanEmail });
        if (!resendErr) {
          setPendingOtpEmail(cleanEmail);
          throw new EmailPendingOtpError(cleanEmail);
        }
        if (/rate limit|too many/i.test(resendErr.message)) {
          setPendingOtpEmail(cleanEmail);
          throw new EmailPendingOtpError(cleanEmail, "Esse e-mail já iniciou um cadastro e aguarda confirmação. Digite o código enviado ou aguarde alguns instantes para reenviar.");
        }
        throw new EmailAlreadyRegisteredError();
      };
      const { data, error } = await client().auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: { name, full_name: name },
        },
      });
      if (error) {
        if (/already registered|already exists|user already/i.test(error.message)) {
          await handleExisting();
        }
        if (/password/i.test(error.message)) {
          throw new Error("Use uma senha mais forte (mínimo de 6 caracteres).");
        }
        if (/rate limit|too many/i.test(error.message)) {
          throw new Error("Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.");
        }
        throw new Error("Não foi possível criar a conta. Tente novamente.");
      }
      // Quando a confirmação de e-mail está ativa, o Supabase retorna identities vazio para e-mails já cadastrados.
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        await handleExisting();
      }
      if (data.session && !isConfirmedSession(data.session)) {
        await client().auth.signOut({ scope: "local" }).catch(() => {});
        setPendingOtpEmail(cleanEmail);
        return { needsConfirmation: true };
      }
      if (!data.session || !data.user?.email_confirmed_at) {
        setPendingOtpEmail(cleanEmail);
        return { needsConfirmation: true };
      }
      clearPendingOtpEmail();
      return { needsConfirmation: false };
    },
    async verifySignupOtp(email, token) {
      const cleanEmail = email.trim();
      const code = token.replace(/\D/g, "").slice(0, 6);
      const { data, error } = await client().auth.verifyOtp({
        email: cleanEmail,
        token: code,
        type: "signup",
      });
      if (error) {
        if (/expired/i.test(error.message)) {
          throw new Error("Código expirado. Toque em \"Reenviar código\" para receber um novo.");
        }
        throw new Error("Código inválido. Confira os 6 dígitos enviados para o seu e-mail.");
      }
      if (!data.session || !isConfirmedSession(data.session)) {
        throw new Error("Não foi possível confirmar sua conta. Tente reenviar o código.");
      }
      clearPendingOtpEmail();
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
