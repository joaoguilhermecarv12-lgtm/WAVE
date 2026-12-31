import { useEffect } from "react";
import Login from "@/pages/Login";
import { WaveApp } from "@/app/WaveApp";
import { usePath } from "@/app/navigation";
import { AuthProvider, useAuth } from "@/auth/AuthProvider";
import { setGuest } from "@/auth/guest";

function Routes() {
  const path = usePath();
  const { user, loading } = useAuth();
  const isPublic = path === "/" || path === "/login";
  const allowed = Boolean(user);
  useEffect(() => {
    setGuest(false);
  }, []);
  useEffect(() => {
    if (!loading && !isPublic && !allowed) {
      window.history.replaceState({}, "", "/login");
      window.dispatchEvent(new PopStateEvent("popstate"));
    } else if (!loading && path === "/" && allowed) {
      window.history.replaceState({}, "", "/app");
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  }, [loading, isPublic, allowed, path]);
  if (isPublic) {
    if (loading && path === "/") return null;
    return <Login />;
  }
  if (loading || !allowed) return null;
  return <WaveApp key={user!.id} />;
}

export default function App() {
  return <AuthProvider><Routes /></AuthProvider>;
}
