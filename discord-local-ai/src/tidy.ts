/**
 * Last look at two kinds of replies she gets wrong now and then whatever she's told: comebacks to
 * weird messages (too long, or a friend's name in them) and made-up fun about a friend (a made-up
 * quote). They're cut where they still read well; what can't be saved is replaced.
 */
const plain = (t: string) => t.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
const count = (t: string) => t.split(/\s+/).filter(Boolean).length;
const escape = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** "kev 2026" is called "kev" too. */
const called = (names: string[]) => [...new Set(names.flatMap(n => [n, n.replace(/\s+\d+$/, "")]))].filter(n => n.length > 2).sort((a, b) => b.length - a.length);
/** Ends on a word that needs more after it. */
const DANGLING = /\b(?:and|or|but|the|an?|to|of|with|for|if|that|who|when|because|like|so|than|in|on|at|my|your|ur|not|no|is|are|was|be|even|just|it['’]?s|they['’]?re|i['’]?m|you['’]?re|there['’]?s|that['’]?s)$/i;
/** Half of a longer thought: "if you want me to do that," on its own. */
const HALF = /^(?:if|when|because|since|unless|after|before|while|once|as)\b/i;

/** Now and then her model just stops: "already did and they're". */
const finished = (t: string) => t.replace(/[,\s]+(?:(?:and|but|so|or)\s+)?(?:it['’]?s|they['’]?re|that['’]?s|there['’]?s|and|but|the|an?)$/i, "");
/** The most of it that fits and still reads as a whole, or "". */
function cutTo(text: string, max: number): string {
  let best = "";
  // Ends of lines and sentences first, then commas and dashes, then where a tail was tacked on.
  for (const end of [/\n+|(?<=[.!?…])\s+/g, /[,;:]\s+|\s+[—–-]\s+|—/g, /\s+(?=(?:no\s+matter|even\s+(?:if|though)|just\s+because|because|unless|and\s+then|but|so\s+that|like\s+(?:it|you|that|a))\b)/gi]) {
    for (const m of text.matchAll(end)) {
      const head = text.slice(0, m.index).trim();
      if (count(head) >= 3 && count(head) <= max && count(head) > count(best) && !DANGLING.test(head) && !HALF.test(head)) best = head;
    }
    if (best) return best;
  }
  return "";
}

/** Her comeback to a weird message: at most `max` words, and nobody's name in it unless they brought it up. "" when it can't be saved. */
export function tidyWeird(reply: string, said: string, names: string[], max: number): string {
  let out = reply.trim();
  for (const n of called(names)) {
    if (plain(said).includes(plain(n))) continue;
    const who = `@?${escape(n)}`;
    // ", kev" and "kev," are only talking to them; anything else is about them.
    out = out.replace(new RegExp(`,\\s*${who}(?=\\s*(?:[,.!?\\n]|$))`, "giu"), "").replace(new RegExp(`(^|\\n)${who}\\s*[,:]\\s*`, "giu"), "$1").trim();
    if (new RegExp(`(?<![\\p{L}\\p{N}])${escape(plain(n))}(?![\\p{L}\\p{N}])`, "u").test(plain(out))) return "";
  }
  out = finished(out);
  return count(out) <= max ? out : cutTo(out, max);
}

const QUOTE = /["“]([^"”\n]{4,})["”]?|(?<![\p{L}\p{N}])['‘]([^'’\n]+(?:['’](?=\p{L})[^'’\n]+)*)['’](?!\p{L})/u;
const words = (t: string) => plain(t).replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
/** Made-up fun about a friend, without lines nobody in the chat said. "" when nothing's left without them. */
function withoutMadeUpQuote(reply: string, heard: string): string {
  let out = reply.trim();
  for (let i = 0; i < 3; i++) {
    const m = out.match(QUOTE), quote = words(m?.[1] || m?.[2] || "");
    if (!m || !quote.includes(" ") || words(heard).includes(quote)) break;
    // The words that led up to it go too: "... and says", "who's always like".
    const head = out.slice(0, m.index).replace(/[\s,:;–—-]+$/, "")
      .replace(/(?:,?\s+(?:and|but|then|who|that|while|with))*(?:\s+(?:still|just|always|only|once|probably|immediately|goes|and))*\s+(?:sa(?:ys?|id|ying)|go(?:es|ing)|asks?|asking|asked|whispers?|whispering|yells?|yelling|texts?|texting|replies|answers|tells\s+(?:you|them|everyone)|thinks?|be\s+like|like|is|was|called|named|reads?|reading|labeled|titled)$/i, "")
      .replace(/(?:[\s,]+(?:and|but|then|who|that|while|with|a|the|just|always|still))+$/i, "").trim();
    if (count(head) < 4) return "";
    out = head;
  }
  return out;
}

const ATTRIBUTED = /\b(?:said|says|asked|texted|sent|replied|told\s+\p{L}+|typed|wrote|posted|(?:your|ur|their|his|her|\p{L}+['’]s))\s*[:,]?\s*["“]([^"”\n]{3,})["”]|["“]([^"”\n]{3,})["”]\s*(?:message|msg|text|dm|reply|comment|line)\b/iu;
const NO_REPLY = /\b(?:has|have|had|did|does|do|is|was)n['’]?t\s+(?:even\s+)?(?:repl(?:y|ied)|respond(?:ed)?|answer(?:ed)?|text(?:ed)?|messaged?|read|open(?:ed)?)\b|\bnever\s+(?:replied|responded|texted|messaged)\b|\bon\s+(?:read|seen|delivered)\b|\b(?:your|ur|their|his|her)\s+(?:last\s+)?(?:message|msg|text|dm)s?\b/i;
const TALKED = /\b(?:message[sd]?|msg|text(?:ed|s)?|dm(?:ed|s)?|repl(?:y|ied|ies)|respond(?:ed)?|answer(?:ed|s|ing)?|on\s+read|ghost\w*)\b/i;
/**
 * She talks about a message as if it's real ("he still hasn't replied to your "u still" message"),
 * but nobody in the chat sent it or brought one up.
 */
export function madeUpMessage(reply: string, heard: string): boolean {
  const m = reply.match(ATTRIBUTED), quote = words(m?.[1] || m?.[2] || "");
  if (quote && !words(heard).includes(quote)) return true;
  return NO_REPLY.test(reply) && !TALKED.test(heard);
}

/** Guessed from a name like Ramón, when nobody was talking about it. */
const FROM_THE_NAME = /\b(?:tacos?|burritos?|quesadillas?|salsa|tortillas?|tamales?|enchiladas?|churros?|guac\w*|sombreros?|maracas?|mariachi|piñatas?|pinatas?|nahuatl|aztec\w*|cartel|siesta|kimchi|sushi|chopsticks|curry)\b/i;
/** Made-up fun about a friend, at most `max` words and with nothing made up about what they said or where they're from. "" when it can't be saved. */
export function tidyFun(reply: string, heard: string, max = 22): string {
  if (FROM_THE_NAME.test(reply) && !FROM_THE_NAME.test(heard)) return "";
  const out = finished(withoutMadeUpQuote(reply, heard));
  return count(out) <= max ? out : cutTo(out, max);
}
const NO_IDEA = ["idk them well enough to make that up yet", "i got nothing, they're too mysterious", "still working on that one, ask me later", "can't picture it and i tried", "that one's between them and god", "somebody tell me one fact about them first"];
/** When every try came out wrong. */
export function noFun(recent: string[], random = Math.random()): string {
  const fresh = NO_IDEA.filter(l => !recent.includes(l)), from = fresh.length ? fresh : NO_IDEA;
  return from[Math.min(from.length - 1, Math.floor(random * from.length))]!;
}
