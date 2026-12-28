import { json } from "./http.js";

// Valida o token no Supabase Auth. Responde 401/502 e devolve null quando não autoriza.
export async function requireUser(req, res, origin, apikey) {
  const token = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/.exec(req.headers?.authorization || "")?.[1];
  const deny = () => { res.setHeader("WWW-Authenticate", "Bearer"); json(res, 401, { error: "Entre em uma conta para publicar." }); return null; };
  if (!token) return deny();
  try {
    const response = await fetch(`${origin}/auth/v1/user`, { headers: { apikey, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) });
    if (response.status === 401 || response.status === 403) return deny();
    if (!response.ok) throw new Error("auth");
    const user = await response.json();
    return user?.id ? { id: user.id, token } : deny();
  } catch {
    json(res, 502, { error: "Não foi possível validar a sessão." });
    return null;
  }
}
