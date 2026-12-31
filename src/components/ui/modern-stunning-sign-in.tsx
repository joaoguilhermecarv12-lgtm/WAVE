"use client";

import * as React from "react";
import { useRef, useState } from "react";
import { EmailNotConfirmedError } from "@/auth/AuthProvider";

export interface SignIn1Props {
  title?: string;
  recovering?: boolean;
  onSignIn: (email: string, password: string) => Promise<void>;
  onSignUp: (email: string, password: string, displayName: string) => Promise<string | void>;
  onResendConfirmation: (email: string) => Promise<string>;
  onReset: (email: string) => Promise<string>;
  onUpdatePassword: (password: string) => Promise<void>;
  onGoogle: () => Promise<string | void>;
  onGuest: () => Promise<void>;
}

const SignIn1 = ({
  title = "Wave.",
  recovering,
  onSignIn,
  onSignUp,
  onResendConfirmation,
  onReset,
  onUpdatePassword,
  onGoogle,
  onGuest,
}: SignIn1Props) => {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [needsResend, setNeedsResend] = useState(false);
  const busy = useRef(false);

  const validateEmail = (value: string) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  };

  const switchMode = (next: "signin" | "signup") => {
    setMode(next);
    setError("");
    setInfo("");
    setNeedsResend(false);
  };

  const run = async (action: () => Promise<string | void>) => {
    if (busy.current) return;
    busy.current = true;
    setError("");
    setInfo("");
    setNeedsResend(false);
    try {
      setInfo((await action()) || "");
    } catch (err) {
      if (err instanceof EmailNotConfirmedError) setNeedsResend(true);
      setError(err instanceof Error ? err.message : "Falha na autenticação.");
    } finally {
      busy.current = false;
    }
  };

  const fail = (message: string) => {
    setInfo("");
    setNeedsResend(false);
    setError(message);
  };

  const handleSignIn = () => {
    if (recovering) {
      if (password.length < 6) return fail("A nova senha deve ter pelo menos 6 caracteres.");
      return void run(() => onUpdatePassword(password));
    }
    if (!email.trim() || !password) return fail("Preencha seu e-mail e senha.");
    if (!validateEmail(email.trim())) return fail("Digite um e-mail válido.");
    void run(() => onSignIn(email.trim(), password));
  };

  const handleSignUp = () => {
    const cleanName = displayName.trim();
    const cleanEmail = email.trim();
    if (!cleanName) return fail("Digite seu nome de exibição.");
    if (!cleanEmail || !validateEmail(cleanEmail)) return fail("Digite um e-mail válido.");
    if (password.length < 6) return fail("A senha deve ter pelo menos 6 caracteres.");
    if (password !== confirmPassword) return fail("As senhas não coincidem.");
    void run(async () => {
      const msg = await onSignUp(cleanEmail, password, cleanName);
      if (msg) {
        setPassword("");
        setConfirmPassword("");
      }
      return msg;
    });
  };

  const handleReset = () => {
    if (!validateEmail(email.trim())) return fail("Digite seu e-mail no campo acima.");
    void run(() => onReset(email.trim()));
  };

  const handleResend = () => {
    if (!validateEmail(email.trim())) return fail("Digite um e-mail válido.");
    void run(() => onResendConfirmation(email.trim()));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === "signup" && !recovering) handleSignUp();
    else handleSignIn();
  };

  const isSignUp = mode === "signup" && !recovering;
  const shownInfo = info || (recovering ? "Digite a nova senha em Password e toque em Sign in." : "");

  return (
    <div className="relative z-10 w-full max-w-sm rounded-3xl bg-gradient-to-r from-[#ffffff10] to-[#121212]/90 backdrop-blur-md shadow-2xl border border-white/10 p-8 flex flex-col items-center">
      {/* Logo */}
      <div className="flex items-center justify-center w-12 h-12 rounded-full bg-white/15 mb-6 shadow-lg overflow-hidden">
        <svg viewBox="0 0 48 48" className="w-12 h-12" aria-hidden="true">
          <defs>
            <pattern
              id="waveStripes"
              width="8"
              height="8"
              patternTransform="rotate(45 0 0)"
              patternUnits="userSpaceOnUse"
            >
              <line
                x1="0"
                y1="0"
                x2="0"
                y2="8"
                stroke="#ffffff"
                strokeWidth="4"
              />
            </pattern>
          </defs>
          <circle cx="24" cy="24" r="22" fill="url(#waveStripes)" />
        </svg>
      </div>

      {/* Title */}
      <h2 className="text-2xl font-semibold text-white mb-6 text-center">
        {title}
      </h2>

      {/* Form */}
      <form className="flex flex-col w-full gap-4" onSubmit={handleSubmit} noValidate>
        <div className="w-full flex flex-col gap-3">
          {isSignUp && (
            <input
              placeholder="Nome de exibição"
              type="text"
              autoComplete="name"
              maxLength={80}
              value={displayName}
              className="w-full px-5 py-3 rounded-xl bg-white/10 text-white placeholder-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-gray-400"
              onChange={(e) => setDisplayName(e.target.value)}
            />
          )}
          <input
            placeholder="Email"
            type="email"
            autoComplete="email"
            value={email}
            className="w-full px-5 py-3 rounded-xl bg-white/10 text-white placeholder-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-gray-400"
            onChange={(e) => setEmail(e.target.value)}
          />
          <input
            placeholder={isSignUp ? "Senha (mín. 6 caracteres)" : "Password"}
            type="password"
            autoComplete={isSignUp ? "new-password" : "current-password"}
            value={password}
            className="w-full px-5 py-3 rounded-xl bg-white/10 text-white placeholder-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-gray-400"
            onChange={(e) => setPassword(e.target.value)}
          />
          {isSignUp && (
            <input
              placeholder="Confirmar senha"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              className="w-full px-5 py-3 rounded-xl bg-white/10 text-white placeholder-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-gray-400"
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          )}

          {!isSignUp && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleReset}
                className="text-xs text-gray-400 hover:text-white transition"
              >
                Esqueci minha senha
              </button>
            </div>
          )}

          {error && (
            <div className="text-xs text-red-400 text-left space-y-1">
              <p>{error}</p>
              {needsResend && (
                <button
                  type="button"
                  onClick={handleResend}
                  className="underline text-white/90 hover:text-white transition"
                >
                  Reenviar e-mail de confirmação
                </button>
              )}
            </div>
          )}
          {shownInfo && (
            <div className="text-xs text-emerald-300 text-left">{shownInfo}</div>
          )}
        </div>

        <hr className="opacity-10" />

        <div className="flex flex-col gap-2.5">
          <button
            type="submit"
            className="w-full bg-white/10 text-white font-medium px-5 py-3 rounded-full shadow hover:bg-white/20 transition text-sm"
          >
            {isSignUp ? "Criar conta" : "Sign in"}
          </button>

          {/* Google Sign In */}
          <button
            type="button"
            onClick={() => void run(onGoogle)}
            className="w-full flex items-center justify-center gap-2 bg-gradient-to-b from-[#232526] to-[#2d2e30] rounded-full px-5 py-3 font-medium text-white shadow hover:brightness-110 transition text-sm"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                fill="#4285F4"
              />
              <path
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                fill="#34A853"
              />
              <path
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                fill="#FBBC05"
              />
              <path
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                fill="#EA4335"
              />
            </svg>
            Continue with Google
          </button>

          {/* Guest Button */}
          <button
            type="button"
            onClick={() => void run(onGuest)}
            className="w-full text-center text-xs text-white/60 hover:text-white transition py-1.5"
          >
            Entrar sem login (temporário)
          </button>

          <div className="w-full text-center mt-1">
            {isSignUp ? (
              <span className="text-xs text-gray-400">
                Já tem uma conta?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("signin")}
                  className="underline text-white/80 hover:text-white"
                >
                  Entrar
                </button>
              </span>
            ) : (
              <span className="text-xs text-gray-400">
                Não tem uma conta?{" "}
                <button
                  type="button"
                  onClick={() => switchMode("signup")}
                  className="underline text-white/80 hover:text-white"
                >
                  Criar conta
                </button>
              </span>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};

export { SignIn1 };
export default SignIn1;
