export function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().trim();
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
    else if (text.split(/\s+/).some(w => w === q)) best = Math.min(best, 1.5 + bias);
    else if (text.includes(q)) best = Math.min(best, 2 + bias);
    else if (q.length >= 4 && q.length <= 40) {
      for (const word of text.split(/\s+/)) {
        if (Math.abs(word.length - q.length) <= 2) {
          const d = distance(q, word);
          if (d <= (q.length > 7 ? 2 : 1)) best = Math.min(best, 3 + d + bias);
        }
      }
    }
  }
  return best;
}
