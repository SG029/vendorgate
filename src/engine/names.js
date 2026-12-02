// Company-name normalisation + similarity.

const SUFFIXES = [
  [/\bpvt\b/g, 'private'], [/\bpte\b/g, 'private'], [/\bltd\b/g, 'limited'], [/\binc\b/g, 'incorporated'],
  [/\bcorp\b/g, 'corporation'], [/\bco\b/g, 'company'], [/\bllp\b/g, 'limited liability partnership'],
  [/\b(&|and)\b/g, 'and'],
];

export function normaliseName(name = '') {
  let s = name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  s = s.replace(/[.,'"()]/g, ' ').replace(/&/g, ' and ');
  for (const [re, rep] of SUFFIXES) s = s.replace(re, rep);
  return s.replace(/\s+/g, ' ').trim();
}

function bigrams(s) {
  const t = s.replace(/\s+/g, ' ');
  const out = new Map();
  for (let i = 0; i < t.length - 1; i++) {
    const g = t.slice(i, i + 2);
    out.set(g, (out.get(g) || 0) + 1);
  }
  return out;
}

// Sørensen–Dice on character bigrams of the *raw lower-cased* names,
// and on the *normalised* names. Returns both so we can explain the result.
export function nameSimilarity(a, b) {
  const dice = (x, y) => {
    if (!x || !y) return 0;
    if (x === y) return 1;
    const A = bigrams(x), B = bigrams(y);
    let inter = 0, total = 0;
    for (const [g, n] of A) { inter += Math.min(n, B.get(g) || 0); total += n; }
    for (const [, n] of B) total += n;
    return (2 * inter) / total;
  };
  const raw = dice(a.toLowerCase().trim(), b.toLowerCase().trim());
  const norm = dice(normaliseName(a), normaliseName(b));
  return { raw, normalised: norm, score: Math.max(raw, norm) };
}

export const pct = (x) => `${Math.round(x * 100)}%`;
