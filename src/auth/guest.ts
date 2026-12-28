export function isGuest() {
  try { return localStorage.getItem("wave_guest") === "true"; } catch { return false; }
}
export function setGuest(value: boolean) {
  try {
    if (value) localStorage.setItem("wave_guest", "true");
    else localStorage.removeItem("wave_guest");
    localStorage.removeItem("wave_user_email");
  } catch { /* armazenamento indisponível */ }
}
