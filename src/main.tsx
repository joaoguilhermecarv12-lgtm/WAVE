import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import LoginPage from "./pages/LoginPage";
import "./index.css";

// Provisório: substituir pelo Web Player
function Player() {
  if (localStorage.getItem("wave_guest") !== "true") return <Navigate to="/login" replace />;
  return <main className="p-6">Wave. — Web Player em construção</main>;
}

createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<Player />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </BrowserRouter>
);
