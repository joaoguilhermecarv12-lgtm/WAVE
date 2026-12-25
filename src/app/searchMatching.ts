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
  for (const field of fields) {
    const text = normalizeSearch(field);
    if (text === q) best = Math.min(best, 0);
    else if (text.startsWith(q)) best = Math.min(best, 1);
    else if (text.includes(q)) best = Math.min(best, 2);
    else if (q.length >= 4 && q.length <= 40) {
      for (const word of text.split(/\s+/)) {
        if (Math.abs(word.length - q.length) <= 2) {
          const d = distance(q, word);
          if (d <= (q.length > 7 ? 2 : 1)) best = Math.min(best, 3 + d);
        }
      }
    }
  }
  return best;
}
