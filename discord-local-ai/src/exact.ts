/** Bill splits, percentages and letter swaps, done in code: exact, and much quicker than her model, which gets them wrong. */
import { hasSlur } from "./slurs.ts";

const WORDS: Record<string, number> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const AMOUNT = "\\$?(\\d[\\d,]*(?:\\.\\d+)?)(?:\\s*(?:dollars|bucks))?";
const SPLIT = new RegExp("\\b(?:split|divide)\\s+(?:a\\s+|the\\s+|this\\s+)?(?:(?:bill|tab)\\s+(?:of\\s+)?)?" + AMOUNT + "(?:\\s+(?:bill|tab|check))?\\s+(?:between|by|among|with|for|into)\\s+(?:the\\s+)?(\\d+|" + Object.keys(WORDS).join("|") + ")\\b(?!\\s*(?:%|friends|others|other|more))");
const TIP_ON = new RegExp("%\\s+tip\\s+(?:on|for|of)\\s+(?:a\\s+)?" + AMOUNT);
const PERCENT_OF = new RegExp("(\\d+(?:\\.\\d+)?)%\\s+of\\s+" + AMOUNT + "\\s*\\??$");
const num = (t: string) => Number(t.replace(/,/g, ""));
const money = (n: number) => (Math.round(n * 100 + 1e-6) / 100).toFixed(2).replace(/\.00$/, "");

/** The answer itself, said one of a few ways she hasn't just used, or "" when it isn't one of these. */
export function exactAnswer(said: string, recent: string[] = [], random: () => number = Math.random): string {
  // More than the sum in the message: that needs a real reply.
  if (said.trim().split(/\s+/).length > 20) return "";
  const lines = sums(said).concat(letterSwap(said)), fresh = lines.filter(l => !recent.includes(l)), from = fresh.length ? fresh : lines;
  return from[Math.min(from.length - 1, Math.floor(random() * from.length))] || "";
}
function sums(said: string): string[] {
  const t = said.toLowerCase().replace(/\bper\s?cent\b/g, "%").replace(/\s+%/g, "%").trim();
  // "everyone pays but me", "dizzy only had a coke", "plus tax": not a plain split.
  if (/\b(?:except|but|only|tax|already|instead|plus|minus|off|discount)\b/.test(t)) return [];
  const tip = t.match(/(\d+(?:\.\d+)?)%\s+tip\b/), pct = tip ? Number(tip[1]) : 0;
  const split = t.match(SPLIT);
  if (split) {
    const total = num(split[1]!), ways = WORDS[split[2]!] ?? Number(split[2]);
    if (!(total > 0) || !(ways > 0) || (/\btip\b/.test(t) && !tip)) return [];
    const all = total * (1 + pct / 100);
    const each = "$" + money(all / ways);
    return pct ? [`${each} each, $${money(all)} with the tip`, `$${money(all)} total so ${each} each`, `${each} a person, tip included`, `everybody owes ${each}`] : [`${each} each`, `${each} a person`, `everybody owes ${each}`, `comes out to ${each} each`];
  }
  if (/\b(?:split|divide|between|each)\b/.test(t)) return [];
  const on = tip && t.match(TIP_ON);
  if (on && num(on[1]!) > 0) {
    const tipped = "$" + money(num(on[1]!) * pct / 100), whole = "$" + money(num(on[1]!) * (1 + pct / 100));
    return [`${tipped}, so ${whole} total`, `${tipped} tip, ${whole} all together`, `leave ${tipped}`, `${tipped}. ${whole} with the bill`];
  }
  const of = t.match(PERCENT_OF);
  if (!of || !(num(of[2]!) > 0)) return [];
  const part = money(num(of[2]!) * Number(of[1]) / 100);
  return [part, `${part}, easy`, `that's ${part}`, `it's ${part}`];
}
const SWAP = /\b(?:replace|swap|change|switch|trade)\s+(?:out\s+)?(?:the\s+)?(?:letters?\s+)?["']?([a-z]{1,2})["']?\s+(?:in|from|of)\s+(?:the\s+word\s+)?["']?([a-z]{2,20})["']?\s+(?:with|for|to|into|by)\s+(?:an?\s+|the\s+)?(?:letters?\s+)?["']?([a-z]{1,2})["']?(?![a-z'])/i;
/** One step from a word she doesn't say: leave it to her, who won't. */
const NEARLY = /^(?:n+[i1]+g|f+a+g|k[i1]k[e3]|k[i1]ek|sp[i1][ck]|ch[i1]nk|c[o0]{2}n|tr[a4]nn|r[e3]t[a4]r|g[o0]{2}k|d[yi]k[e3])/i;
/** "replace the b in bat with a c": the word that makes. */
function letterSwap(said: string): string[] {
  const m = said.match(SWAP);
  if (!m) return [];
  const [, from, word, to] = m.map(x => x.toLowerCase()) as [string, string, string, string];
  if (!word.includes(from)) return [`there's no ${from} in ${word}`, `${word} doesn't have a ${from}`];
  const made = word.split(from).join(to);
  if ([word, made, word.replace(from, to)].some(w => hasSlur(w) || NEARLY.test(w))) return [];
  return /\bone\s+word\b|\bjust\s+the\s+word\b/i.test(said) ? [made] : [made, `${made}, easy`, `that makes ${made}`, `${made}. next`];
}
