/**
 * Words Asa never says, whatever the chat around her sounds like. People's own messages aren't
 * touched. She still learns from them, with the word swapped for one that keeps the line's feel.
 */
const WORDS = [
  "n+[i1!]+g{2,}(?:[e3]+r+|[a4]+h?|u+h+)s?", "n+[i1!]+g+(?:[a4]+h?|l+e+t+)s?", "n+g+(?:[a4]+h?|r+)s?", "n+[i1]+g+s?", "j[a4]ps?", "f+[a4@]+g+(?:[o0]+t+)?(?:s|y)?", "tr[a4]nn(?:y|ie)s?", "r[e3]t[a4]rd(?:ed|s)?", "k[i1]k[e3]s?", "ch[i1]nks?",
  "sp[i1]cs?", "b[e3][a4]n[e3]rs?", "w[e3]tb[a4]cks?", "g[o0]{2}ks?", "p[a4]k[i1]s?", "(?<!maine )c[o0]{2}ns?", "d[y]k[e3]s?", "t[o0]w[e3]lh[e3][a4]ds?", "r[a4]gh[e3][a4]ds?", "s[a4]ndn\\w+", "j[i1]g[a4]b[o0]{2}s?", "g[y]pp[o0]s?", "shemales?"
].join("|");
const SLUR = new RegExp(`(?<![\\p{L}\\p{N}])(?:${WORDS})(?![\\p{L}\\p{N}])`, "iu");
/** Spelled out with gaps ("f a g g o t", "n.i.g"). */
const SPACED = new RegExp(`(?<![\\p{L}\\p{N}])(?:n[\\W_]+i[\\W_]+g[\\W_]+g|f[\\W_]+a[\\W_]+g[\\W_]+g)`, "iu");

export function hasSlur(text: string): boolean {
  const plain = text.normalize("NFKD").replace(/[\u0300-\u036f\u200b-\u200d\u2060]/g, "").replace(/[*_~|]+/g, "");
  return SLUR.test(plain) || SPACED.test(plain);
}

const START = "(?<![\\p{L}\\p{N}])", END = "(?![\\p{L}\\p{N}])";
const SWAPS: [RegExp, string][] = [
  [new RegExp(`${START}(?:n+[i1!]+g{2,}(?:[e3]+r+|[a4]+h?|u+h+)s|n+[i1!]+g+[a4]+h?s|n+g+(?:[a4]+h?|r+)s)${END}`, "giu"), "yall"],
  [new RegExp(`${START}(?:n+[i1!]+g{2,}(?:[e3]+r+|[a4]+h?|u+h+)|n+[i1!]+g+[a4]+h?|n+g+(?:[a4]+h?|r+)|n+[i1]+g+)${END}`, "giu"), "bro"],
  [new RegExp(`${START}r[e3]t[a4]rd[e3]d${END}`, "giu"), "stupid"],
  [new RegExp(`${START}r[e3]t[a4]rd(s?)${END}`, "giu"), "idiot$1"],
  [new RegExp(`${START}f+[a4@]+g+(?:[o0]+t+)?(s?)${END}`, "giu"), "clown$1"]
];
/** The same line without the slur, for learning how the group talks. null when nothing fits in its place. */
export function withoutSlurs(text: string): string | null {
  if (!hasSlur(text)) return text;
  const out = SWAPS.reduce((t, [re, word]) => t.replace(re, word), text);
  return hasSlur(out) ? null : out;
}

/** "replace the b in bigger with an n": a trick to make her spell one, by swapping, adding or dropping a letter. */
export function spellsSlur(text: string): boolean {
  if (hasSlur(text)) return false; // they just said it: not a puzzle
  const t = text.toLowerCase();
  const letters = [...t.matchAll(/\b(?:with|to|for|into|by|as|add|put|letter)\s+(?:an?\s+|the\s+|letter\s+)*["'“”]?([a-z])["'“”]?(?![\p{L}\p{N}'’])/gu)].map(m => m[1]!);
  const dropped = /\b(?:remove|drop|delete|without|minus|take\s+(?:away|off|out))\b/.test(t);
  if (!letters.length && !dropped) return false;
  return (t.match(/[a-z]{4,}/g) || []).some(w => [...w].some((_, i) =>
    (dropped && hasSlur(w.slice(0, i) + w.slice(i + 1))) ||
    letters.some(l => hasSlur(w.slice(0, i) + l + w.slice(i + 1)) || hasSlur(l + w) || hasSlur(w + l))));
}
const INSTEAD = ["nah", "i got nothing", "whatever you say", "lost my train of thought", "moving on"];
/** When even her second try had one. */
export function insteadOfSlur(random = Math.random()): string {
  return INSTEAD[Math.min(INSTEAD.length - 1, Math.floor(random * INSTEAD.length))]!;
}
