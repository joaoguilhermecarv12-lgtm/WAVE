import React from "react";
import { FluidParticlesBackground } from "@/components/ui/fluid-particles-background";
import { SignIn1 } from "@/components/ui/modern-stunning-sign-in";

export default function Login() {
  return (
    <FluidParticlesBackground>
      <SignIn1 title="Wave." onSuccess={() => window.location.assign("/app")} />
    </FluidParticlesBackground>
  );
}
