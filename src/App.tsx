import { useEffect } from "react";
import Login from "@/pages/Login";
import { WaveApp } from "@/app/WaveApp";
import { usePath } from "@/app/navigation";
import { AuthProvider, useAuth } from "@/auth/AuthProvider";
import { isGuest } from "@/auth/guest";

function Routes() {
  const path = usePath();
  const { user, loading } = useAuth();
  const isPublic = path === "/" || path === "/login";
  const allowed = Boolean(user) || isGuest();
  useEffect(() => {
    if (!loading && !isPublic && !allowed) {
      window.history.replaceState({}, "", "/login");
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  }, [loading, isPublic, allowed]);
  if (isPublic) return <Login />;
  if (loading || !allowed) return null;
  // A chave remonta biblioteca e player ao trocar de conta.
  return <WaveApp key={user?.id ?? "guest"} />;
}

export default function App() {
  return <AuthProvider><Routes /></AuthProvider>;
}
