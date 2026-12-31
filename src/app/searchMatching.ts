export function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().replace(/\s+/g, " ").trim();
}
function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + Number(a[i - 1] !== b[j - 1]));
    row = next;
  }
  return row[b.length];
}
export function searchScore(query: string, ...fields: string[]) {
  const q = normalizeSearch(query);
  if (!q) return Infinity;
  let best = Infinity;
  for (let idx = 0; idx < fields.length; idx++) {
    const field = fields[idx];
    const text = normalizeSearch(field);
    if (!text) continue;
    // Slight tie-breaker favoring earlier fields (e.g. exact track title over album).
    const bias = idx * 0.05;
    if (text === q) best = Math.min(best, 0 + bias);
    else if (text.startsWith(q)) best = Math.min(best, 1 + bias);
    else if (text.split(" ").some(w => w === q)) best = Math.min(best, 1.5 + bias);
    else if (text.includes(q)) best = Math.min(best, 2 + bias);
    else if (q.length >= 4 && q.length <= 40) {
      for (const word of text.split(" ")) {
        if (Math.abs(word.length - q.length) <= 2) {
          const d = distance(q, word);
          if (d <= (q.length > 7 ? 2 : 1)) best = Math.min(best, 3 + d + bias);
        }
      }
    }
  }
  // Multi-word order-independent matching across combined fields (e.g. "Alexa Lh chucro").
  const qTokens = q.split(" ").filter(t => t.length >= 2);
  if (qTokens.length > 1) {
    const combined = normalizeSearch(fields.join(" "));
    const words = combined.split(" ").filter(Boolean);
    let matched = 0;
    for (const qt of qTokens) {
      if (combined.includes(qt)) {
        matched += 1;
      } else if (qt.length >= 4 && words.some(w => Math.abs(w.length - qt.length) <= 2 && distance(qt, w) <= (qt.length > 7 ? 2 : 1))) {
        matched += 0.85;
      }
    }
    const ratio = matched / qTokens.length;
    if (ratio >= 1) best = Math.min(best, 1.75);
    else if (ratio >= 0.6) best = Math.min(best, 2.5 + (1 - ratio));
  }
  return best;
}
