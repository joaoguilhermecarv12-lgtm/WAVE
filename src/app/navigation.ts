import { useEffect, useState } from "react";

export function go(path: string) {
  if (window.location.pathname + window.location.search !== path) {
    window.history.pushState({}, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }
}
export function usePath() {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const update = () => setPath(window.location.pathname);
    window.addEventListener("popstate", update);
    return () => window.removeEventListener("popstate", update);
  }, []);
  return path;
}
export const detailPath = (kind: string, key: string) => `/${kind}/${encodeURIComponent(key)}`;
export function decodePart(part = "") {
  try { return decodeURIComponent(part); } catch { return ""; }
}
