"use client";

import * as React from "react";
import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import {
  clearPendingOtpEmail,
  EmailAlreadyRegisteredError,
  EmailNotConfirmedError,
  EmailPendingOtpError,
  getPendingOtpEmail,
} from "@/auth/AuthProvider";

export interface SignIn1Props {
  title?: string;
  recovering?: boolean;
  onSignIn: (email: string, password: string) => Promise<void>;
  onSignUp: (email: string, password: string, displayName: string) => Promise<string | void>;
  onVerifyOtp: (email: string, token: string) => Promise<void>;
  onResendConfirmation: (email: string) => Promise<string>;
  onReset: (email: string) => Promise<string>;
  onUpdatePassword: (password: string) => Promise<void>;
  onGoogle: () => Promise<string | void>;
  onGuest: () => Promise<void>;
}

const RESEND_COOLDOWN = 60;

const SignIn1 = ({
  title = "Wave.",
  recovering,
  onSignIn,
  onSignUp,
  onVerifyOtp,
  onResendConfirmation,
  onReset,
  onUpdatePassword,
  onGoogle,
  onGuest,
}: SignIn1Props) => {
  const initialPending = !recovering ? getPendingOtpEmail() : "";
  const [mode, setMode] = useState<"signin" | "signup" | "verify">(initialPending ? "verify" : "signin");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState(initialPending);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [highlightGoogle, setHighlightGoogle] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [error, setError] = useState("");
  const [info, setInfo] = useState(
    initialPending ? "Você tem um cadastro aguardando confirmação. Digite o código de 6 dígitos ou reenvie." : ""
  );
  const [needsResend, setNeedsResend] = useState(false);
  const busy = useRef(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown(c => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const validateEmail = (value: string) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  };

  const switchMode = (next: "signin" | "signup" | "verify") => {
    setMode(next);
    setError("");
    setInfo("");
    setNeedsResend(false);
    setHighlightGoogle(false);
    setShowPassword(false);
    setShowConfirm(false);
    if (next !== "verify") setOtp("");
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
      if (err instanceof EmailPendingOtpError) {
        setEmail(err.email);
        setPassword("");
        setConfirmPassword("");
        setOtp("");
        setMode("verify");
        setCooldown(RESEND_COOLDOWN);
        setInfo(err.message);
      } else if (err instanceof EmailAlreadyRegisteredError) {
        setMode("signin");
        setPassword("");
        setConfirmPassword("");
        setHighlightGoogle(true);
        setError(err.message);
      } else {
        if (err instanceof EmailNotConfirmedError) setNeedsResend(true);
        setError(err instanceof Error ? err.message : "Falha na autenticação.");
      }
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
        setOtp("");
        setMode("verify");
        setCooldown(RESEND_COOLDOWN);
      }
      return msg;
    });
  };

  const handleVerify = () => {
    const cleanEmail = email.trim();
    const code = otp.replace(/\D/g, "");
    if (!validateEmail(cleanEmail)) return fail("E-mail inválido.");
    if (code.length !== 6) return fail("Digite o código numérico de 6 dígitos.");
    void run(() => onVerifyOtp(cleanEmail, code));
  };

  const handleReset = () => {
    if (!validateEmail(email.trim())) return fail("Digite seu e-mail no campo acima.");
    void run(() => onReset(email.trim()));
  };

  const handleResend = () => {
    if (cooldown > 0) return;
    if (!validateEmail(email.trim())) return fail("Digite um e-mail válido.");
    void run(async () => {
      const msg = await onResendConfirmation(email.trim());
      setMode("verify");
      setCooldown(RESEND_COOLDOWN);
      return msg;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (recovering) handleSignIn();
    else if (mode === "verify") handleVerify();
    else if (mode === "signup") handleSignUp();
    else handleSignIn();
  };

  const isSignUp = mode === "signup" && !recovering;
  const isVerify = mode === "verify" && !recovering;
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
          {isVerify ? (
            <>
              <p className="text-xs text-gray-300 text-center leading-relaxed">
                Digite o código de 6 dígitos enviado para{" "}
                <span className="text-white font-medium">{email.trim()}</span>.
              </p>
              <input
                placeholder="000000"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otp}
                aria-label="Código de confirmação de 6 dígitos"
                className="w-full px-5 py-3 rounded-xl bg-white/10 text-white placeholder-gray-400 text-center text-lg tracking-[0.4em] font-semibold focus:outline-none focus:ring-2 focus:ring-gray-400"
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
              />
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={cooldown > 0}
                  onClick={handleResend}
                  className="text-xs text-gray-300 hover:text-white disabled:opacity-50 disabled:cursor-default transition"
                >
                  {cooldown > 0 ? `Reenviar código em ${cooldown}s` : "Reenviar código"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearPendingOtpEmail();
                    setEmail("");
                    setPassword("");
                    setConfirmPassword("");
                    switchMode("signin");
                  }}
                  className="text-xs text-gray-400 hover:text-white underline transition"
                >
                  Usar outro e-mail
                </button>
              </div>
            </>
          ) : (
            <>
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
                onChange={(e) => { setEmail(e.target.value); if (highlightGoogle) setHighlightGoogle(false); }}
              />
              <div className="relative w-full">
                <input
                  placeholder={isSignUp ? "Senha (mín. 6 caracteres)" : "Password"}
                  type={showPassword ? "text" : "password"}
                  autoComplete={isSignUp ? "new-password" : "current-password"}
                  value={password}
                  className="w-full pl-5 pr-11 py-3 rounded-xl bg-white/10 text-white placeholder-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-gray-400"
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  onClick={() => setShowPassword(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-300 hover:text-white transition p-1"
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
              {isSignUp && (
                <div className="relative w-full">
                  <input
                    placeholder="Confirmar senha"
                    type={showConfirm ? "text" : "password"}
                    autoComplete="new-password"
                    value={confirmPassword}
                    className="w-full pl-5 pr-11 py-3 rounded-xl bg-white/10 text-white placeholder-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-gray-400"
                    onChange={(e) => setConfirmPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    aria-label={showConfirm ? "Ocultar senha" : "Mostrar senha"}
                    onClick={() => setShowConfirm(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-300 hover:text-white transition p-1"
                  >
                    {showConfirm ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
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
            </>
          )}

          {error && (
            <div className="text-xs text-red-400 text-left space-y-1">
              <p>{error}</p>
              {needsResend && (
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => switchMode("verify")}
                    className="underline text-white/90 hover:text-white transition"
                  >
                    Digitar código
                  </button>
                  <button
                    type="button"
                    onClick={handleResend}
                    className="underline text-white/90 hover:text-white transition"
                  >
                    Reenviar código
                  </button>
                </div>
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
            {isVerify ? "Confirmar código" : isSignUp ? "Criar conta" : "Sign in"}
          </button>

          {/* Google Sign In */}
          <button
            type="button"
            onClick={() => void run(onGoogle)}
            className={`w-full flex items-center justify-center gap-2 bg-gradient-to-b from-[#232526] to-[#2d2e30] rounded-full px-5 py-3 font-medium text-white shadow hover:brightness-110 transition text-sm ${
              highlightGoogle ? "ring-2 ring-white/80 brightness-110" : ""
            }`}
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
            {isSignUp || isVerify ? (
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
