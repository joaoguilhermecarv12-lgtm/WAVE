export function json(res, status, body, cache = false) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", cache ? "public, s-maxage=3600, stale-while-revalidate=86400" : "no-store");
  res.end(JSON.stringify(body));
}
export function params(req) {
  return new URL(req.url || "/", "http://localhost").searchParams;
}
export async function upstream(url, headers = {}) {
  const response = await fetch(url, { headers: { Accept: "application/json", ...headers }, signal: AbortSignal.timeout(8000) });
  if (!response.ok) return { status: response.status, data: null };
  if (!response.headers.get("content-type")?.includes("json")) throw new Error("Resposta inválida do serviço.");
  return { status: response.status, data: await response.json() };
}
