import { json } from "../server/http.js";
import { readBody } from "../server/body.js";

const cache = new Map();

async function translateChunk(text, target = "pt") {
  const url = new URL("https://translate.googleapis.com/translate_a/single");
  url.searchParams.set("client", "gtx");
  url.searchParams.set("sl", "auto");
  url.searchParams.set("tl", target);
  url.searchParams.set("dt", "t");
  url.searchParams.set("q", text);
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error("translate_upstream");
  const data = await response.json();
  if (!Array.isArray(data?.[0])) throw new Error("translate_format");
  return data[0].map(part => (Array.isArray(part) ? String(part[0] || "") : "")).join("");
}

export default async function translate(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return json(res, 405, { error: "Método não permitido." });
  }
  try {
    const body = JSON.parse((await readBody(req, 32768)).toString());
    const rawLines = Array.isArray(body?.lines) ? body.lines : [];
    const lines = rawLines.slice(0, 180).map(l => String(l ?? "").trim());
    if (!lines.length) return json(res, 400, { error: "Nenhuma linha enviada." });

    const key = lines.join("\n").slice(0, 4000);
    const hit = cache.get(key);
    if (hit && hit.expires > Date.now()) {
      return json(res, 200, { lines: hit.value }, true);
    }

    // Batch lines into ~1200-char chunks so GET URL length stays well within limits.
    const translated = new Array(lines.length).fill("");
    let i = 0;
    while (i < lines.length) {
      const batch = [];
      const indices = [];
      let len = 0;
      while (i < lines.length && (len + lines[i].length < 1100 || batch.length === 0)) {
        const line = lines[i];
        if (line) {
          batch.push(line);
          indices.push(i);
          len += line.length + 1;
        }
        i++;
      }
      if (batch.length) {
        const joined = await translateChunk(batch.join("\n"), "pt");
        const parts = joined.split("\n");
        for (let j = 0; j < indices.length; j++) {
          translated[indices[j]] = (parts[j] || "").trim();
        }
      }
    }

    if (cache.size >= 128) cache.delete(cache.keys().next().value);
    cache.set(key, { value: translated, expires: Date.now() + 86400000 });
    return json(res, 200, { lines: translated }, true);
  } catch {
    return json(res, 502, { error: "Tradução indisponível no momento." });
  }
}
