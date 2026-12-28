import { json } from "../server/http.js";
import { readBody } from "../server/body.js";
import { requireUser } from "../server/require-user.js";
import { randomUUID } from "node:crypto";

export default async function upload(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return json(res, 405, { error: "Método não permitido." }); }
  const base = process.env.SUPABASE_URL, key = process.env.SUPABASE_ANON_KEY;
  if (!base || !key) return json(res, 503, { error: "Storage não configurado." });
  try {
    const origin = new URL(base).origin;
    const user = await requireUser(req, res, origin, key);
    if (!user) return;
    const data = await readBody(req, 4 * 1024 * 1024);
    if (data.length < 4 || !(data.subarray(0, 3).toString() === "ID3" || (data[0] === 0xff && (data[1] & 0xe0) === 0xe0)))
      return json(res, 400, { error: "Envie um MP3 de até 4 MB." });
    const path = `wave-audio/${randomUUID()}.mp3`;
    const response = await fetch(`${origin}/storage/v1/object/${path}`, { method: "POST", headers: { apikey: key, Authorization: `Bearer ${user.token}`, "Content-Type": "audio/mpeg" }, body: data, signal: AbortSignal.timeout(15000) });
    if (!response.ok) return json(res, 502, { error: "Não foi possível enviar o arquivo." });
    return json(res, 200, { audio_url: `${origin}/storage/v1/object/public/${path}` });
  } catch { return json(res, 400, { error: "Não foi possível processar o arquivo. Limite de 4 MB." }); }
}
