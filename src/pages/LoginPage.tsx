import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";

// TODO: ligar aos provedores de autenticação reais
type Provider = "google" | "github" | "email";

const hard = "border border-[#333] shadow-[2px_2px_0_#333] transition active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600";
const main = `${hard} flex h-7 w-full items-center justify-center gap-1.5 rounded bg-white text-[10px] font-semibold hover:bg-neutral-100`;
const small = `${hard} h-6 rounded bg-[#e6e6e6] px-1 text-[8.5px] font-bold hover:bg-white`;

export default function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");

  const signIn = (provider: Provider) => {
    console.info("Login ainda não implementado:", provider, provider === "email" ? email : "");
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    signIn("email");
  };

  const enterAsGuest = () => {
    try {
      localStorage.setItem("wave_guest", "true");
    } catch {
      console.warn("Não foi possível salvar o modo visitante.");
    }
    navigate("/", { replace: true });
  };

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#09090b] px-4 py-6 font-[Inter,system-ui,sans-serif]">
      <div className="flex items-center gap-1.5 text-white">
        <span aria-hidden className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-white/10 text-xs">♫</span>
        <span className="text-xs font-bold">Wave.</span>
      </div>

      <section className="w-full max-w-[223px] rounded border border-[#333] bg-[#d3d3d3] p-[13px] text-[#323232] shadow-[2px_3px_0_#333]">
        <h1 className="text-[13px] font-bold leading-4">
          Welcome,
          <span className="block text-[10.5px] font-semibold leading-3 text-[#555]">sign in to continue</span>
        </h1>

        <div className="mt-4 space-y-3">
          <button type="button" className={main} onClick={() => signIn("google")}>
            <svg aria-hidden width="11" height="11" viewBox="0 0 48 48">
              <path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.6l6.9-6.9C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.2l8 6.2C12.4 13.7 17.7 9.5 24 9.5z" />
              <path fill="#4285F4" d="M47 24.6c0-1.6-.2-3.1-.4-4.6H24v9h12.9c-.6 3-2.3 5.5-4.8 7.2l7.7 6C44.4 38 47 31.8 47 24.6z" />
              <path fill="#FBBC05" d="M10.5 28.6A14.5 14.5 0 0 1 9.7 24c0-1.6.3-3.1.8-4.6l-8-6.2A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.8z" />
              <path fill="#34A853" d="M24 48c6.5 0 12-2.1 15.9-5.8l-7.7-6c-2.2 1.4-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.9l-8 6.2C6.5 42.6 14.6 48 24 48z" />
            </svg>
            Continue with Google
          </button>
          <button type="button" className={main} onClick={() => signIn("github")}>
            <svg aria-hidden width="11" height="11" viewBox="0 0 16 16" fill="currentColor">
              <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38v-1.33c-2.23.48-2.7-1.07-2.7-1.07-.36-.93-.89-1.17-.89-1.17-.73-.5.05-.49.05-.49.8.06 1.23.83 1.23.83.72 1.23 1.87.87 2.33.66.07-.52.28-.87.5-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.2c0 .21.15.46.55.38A8 8 0 0 0 16 8c0-4.42-3.58-8-8-8z" />
            </svg>
            Continue with Github
          </button>
        </div>

        <div className="my-3 flex items-center gap-1.5 text-[8px]">
          <span className="h-px flex-1 bg-[#555]" />OR<span className="h-px flex-1 bg-[#555]" />
        </div>

        <form onSubmit={submit} className="space-y-3">
          <input
            type="email" required autoComplete="email" aria-label="Email" placeholder="Email"
            value={email} onChange={(e) => setEmail(e.target.value)}
            className={`${hard} h-7 w-full bg-white px-2 text-[10px] font-semibold active:translate-x-0 active:translate-y-0`}
          />
          <button type="submit" className={main}>Continue <span aria-hidden>→</span></button>
        </form>

        <button type="button" onClick={enterAsGuest} className="mt-2.5 w-full text-center text-[9px] font-semibold text-[#555] underline underline-offset-2 hover:text-black">
          Entrar sem login (temporário)
        </button>

        {/* TODO: ligar às rotas de cadastro e recuperação de senha */}
        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
          <button type="button" className={small}>Criar conta</button>
          <button type="button" className={small}>Esqueci minha senha</button>
        </div>
      </section>
    </main>
  );
}
