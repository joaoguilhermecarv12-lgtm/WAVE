import { AuthForm } from "../components/ui/auth-form";

const aura =
  "radial-gradient(60% 50% at 15% 10%, rgba(70,90,125,.28), transparent 70%)," +
  "radial-gradient(50% 45% at 85% 35%, rgba(90,105,120,.16), transparent 70%)," +
  "radial-gradient(45% 45% at 90% 95%, rgba(130,80,140,.22), transparent 70%)";

const grid =
  "linear-gradient(rgba(255,255,255,.03) 1px, transparent 1px)," +
  "linear-gradient(90deg, rgba(255,255,255,.03) 1px, transparent 1px)";

export default function LoginPage() {
  return (
    <main className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-[#08080A] px-4 py-10 font-sans">
      <div aria-hidden className="absolute inset-0 -z-10" style={{ backgroundImage: aura }} />
      <div aria-hidden className="absolute inset-0 -z-10" style={{ backgroundImage: grid, backgroundSize: "48px 48px" }} />

      <section className="w-full max-w-[440px] rounded-3xl border border-white/[0.12] bg-[#121216]/75 p-8 shadow-2xl shadow-black/60 backdrop-blur-2xl sm:p-10">
        <header className="mb-8 text-center">
          <span aria-hidden className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/10 bg-white/[0.08] text-2xl text-white">♫</span>
          <h1 className="text-3xl font-bold tracking-tight text-white">Wave.</h1>
          <p className="mt-2 text-sm text-white/60">Sua música em áudio Lossless. Sem anúncios.</p>
        </header>
        <AuthForm />
      </section>
    </main>
  );
}
