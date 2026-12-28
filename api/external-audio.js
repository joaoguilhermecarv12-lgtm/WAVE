import { json, params } from "../server/http.js";

// Fonte de áudio autorizada. Contrato: GET <base>/tracks/<id> -> { "audioUrl": "https://..." }
export default async function externalAudio(req, res) {
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return json(res, 405, { error: "Método não permitido." }); }
  const id = params(req).get("id") || "";
  if (!/^\d{1,15}$/.test(id)) return json(res, 400, { error: "ID inválido." });
  const base = process.env.EXTERNAL_AUDIO_API_URL;
  if (!base) return json(res, 200, { audioUrl: null });
  try {
    const url = new URL(`${base.replace(/\/+$/, "")}/tracks/${id}`);
    const response = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
    const audio = response.ok ? (await response.json())?.audioUrl : null;
    return json(res, 200, { audioUrl: typeof audio === "string" && audio.startsWith("https://") ? audio : null });
  } catch { return json(res, 200, { audioUrl: null }); }
}
