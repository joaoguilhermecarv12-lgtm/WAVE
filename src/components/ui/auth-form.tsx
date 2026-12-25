import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";

const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70";
const glass = `${focus} flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-white/10 bg-white/[0.06] text-[15px] font-medium text-white transition-colors hover:bg-white/[0.12]`;
const link = `${focus} rounded px-1 py-2 text-sm text-white/60 transition-colors hover:text-white`;

export function AuthForm() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState("");

  // TODO: ligar à autenticação real
  const soon = (action: string) => setNotice(`${action}: ainda não disponível. Use o acesso temporário.`);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    soon("Login com email");
  };

  const enterAsGuest = () => {
    try {
      localStorage.setItem("wave_guest", "true");
    } catch {
      setNotice("Não foi possível salvar o acesso de visitante.");
      return;
    }
    navigate("/", { replace: true });
  };

  return (
    <div className="space-y-4">
      <button type="button" className={glass} onClick={() => soon("Login com Google")}>
        <svg aria-hidden width="18" height="18" viewBox="0 0 48 48">
              <path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z" />
              <path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.3 5.5-4.8 7.2l7.7 6C44.4 38 47 31.8 47 24.6z" />
              <path fill="#FBBC05" d="M10.5 28.6A14.5 14.5 0 0 1 9.7 24c0-1.6.3-3.1.8-4.6l-8-6.2A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8z" />
              <path fill="#34A853" d="M24 48c6.5 0 12-2.1 15.9-5.8l-7.7-6c-2.2 1.4-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.5 42.6 14.6 48 24 48z" />
            </svg>
        Continue with Google
      </button>
      <button type="button" className={glass} onClick={() => soon("Login com GitHub")}>
        <svg aria-hidden width="18" height="18" viewBox="0 0 16 16" fill="currentColor">
              <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38v-1.33c-2.23.48-2.7-1.07-2.7-1.07-.36-.93-.89-1.17-.89-1.17-.73-.5.05-.49.05-.49.8.06 1.23.83 1.23.83.72 1.23 1.87.87 2.33.66.07-.52.28-.87.5-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
            </svg>
        Continue with GitHub
      </button>

      <div className="flex items-center gap-3 py-1 text-xs text-white/40">
        <span className="h-px flex-1 bg-white/10" />ou<span className="h-px flex-1 bg-white/10" />
      </div>

      <form onSubmit={submit} className="space-y-4">
        <input
          type="email" required autoComplete="email" aria-label="Email" placeholder="Email"
          value={email} onChange={(e) => setEmail(e.target.value)}
          className="h-12 w-full rounded-xl border border-white/10 bg-white/[0.05] px-4 text-[15px] text-white outline-none transition-colors placeholder:text-white/40 focus:border-white/30"
        />
        <button type="submit" className={`${focus} h-12 w-full rounded-xl bg-white text-[15px] font-semibold text-black transition-colors hover:bg-white/90`}>
          Continue
        </button>
      </form>

      <p role="status" className="text-center text-sm text-white/70 empty:hidden">{notice}</p>

      <div className="text-center">
        <button type="button" className={link} onClick={enterAsGuest}>Entrar sem login (temporário)</button>
      </div>
      <div className="flex justify-between border-t border-white/10 pt-3">
        <button type="button" className={link} onClick={() => soon("Criar conta")}>Criar conta</button>
        <button type="button" className={link} onClick={() => soon("Recuperar senha")}>Esqueci minha senha</button>
      </div>
    </div>
  );
}
