import Login from "@/pages/Login";
import { WaveApp } from "@/app/WaveApp";
import { usePath } from "@/app/navigation";

// The existing login uses these browser markers for its landing-page navigation.
// They are presentation state and do not establish an authenticated session.
function hasLocalLandingChoice() {
  try {
    return localStorage.getItem("wave_guest") === "true" || Boolean(localStorage.getItem("wave_user_email"));
  } catch { return false; }
}
export default function App() {
  const path = usePath();
  if (path === "/login" || (path === "/" && !hasLocalLandingChoice())) return <Login />;
  return <WaveApp />;
}
