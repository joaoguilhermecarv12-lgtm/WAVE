import Login from "@/pages/Login";
import { WaveApp } from "@/app/WaveApp";
import { usePath } from "@/app/navigation";

export default function App() {
  const path = usePath();
  if (path === "/" || path === "/login") return <Login />;
  return <WaveApp />;
}
