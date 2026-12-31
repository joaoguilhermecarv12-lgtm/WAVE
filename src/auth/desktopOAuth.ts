import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

export type WaveUpdateStatus = {
  status: "checking" | "available" | "up-to-date" | "downloading" | "downloaded" | "error" | "dev";
  version?: string;
  percent?: number;
  message?: string;
};

declare global {
  interface Window {
    waveDesktop?: {
      openOAuth: (url: string) => Promise<void>;
      onOAuthCallback: (listener: (url: string) => void) => () => void;
      getVersion?: () => Promise<string>;
      checkForUpdates?: () => Promise<WaveUpdateStatus>;
      quitAndInstall?: () => Promise<void>;
      setMinimizeToTray?: (enabled: boolean) => Promise<void>;
      onUpdateStatus?: (listener: (payload: WaveUpdateStatus) => void) => () => void;
    };
  }
}

// PKCE só para o login no desktop: os links de e-mail continuam funcionando em qualquer navegador.
let client: SupabaseClient | null = null;
let pending = false;
function oauthClient() {
  client ??= createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_ANON_KEY, {
    auth: { flowType: "pkce", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "wave-desktop-oauth" },
  });
  return client;
}

export async function startDesktopGoogle() {
  const { data, error } = await oauthClient().auth.signInWithOAuth({
    provider: "google", options: { redirectTo: "wave://auth/callback", skipBrowserRedirect: true },
  });
  if (error || !data.url) throw new Error("Login com Google indisponível.");
  await window.waveDesktop!.openOAuth(data.url);
  pending = true;
}

export async function finishDesktopGoogle(callback: string) {
  if (!pending || !supabase) return false;
  const code = new URL(callback).searchParams.get("code");
  if (!code) throw new Error("Login cancelado.");
  const { data, error } = await oauthClient().auth.exchangeCodeForSession(code);
  if (error || !data.session) throw new Error("Não foi possível concluir o login.");
  const result = await supabase.auth.setSession(data.session);
  if (result.error) throw result.error;
  pending = false;
  return true;
}
