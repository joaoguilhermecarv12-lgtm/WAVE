import { FluidParticlesBackground } from "@/components/ui/fluid-particles-background";
import { SignIn1 } from "@/components/ui/modern-stunning-sign-in";
import { useAuth } from "@/auth/AuthProvider";
import { setGuest } from "@/auth/guest";

export default function Login() {
  const auth = useAuth();
  const enter = () => window.location.assign("/app");
  return (
    <FluidParticlesBackground>
      <SignIn1
        title="Wave."
        recovering={auth.recovering}
        onSignIn={async (email, password) => { await auth.signIn(email, password); enter(); }}
        onSignUp={async (email, password) => {
          const { needsConfirmation } = await auth.signUp(email, password);
          if (needsConfirmation) return "Confira seu e-mail para confirmar a conta.";
          enter();
        }}
        onReset={async email => { await auth.resetPassword(email); return "Se houver uma conta, você receberá um e-mail."; }}
        onUpdatePassword={async password => { await auth.updatePassword(password); enter(); }}
        onGoogle={auth.signInWithGoogle}
        onGuest={async () => { await auth.signOut(); setGuest(true); enter(); }}
      />
    </FluidParticlesBackground>
  );
}
