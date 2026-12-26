/**
 * "remind @Dizzy to get on", "tell juno he owes me 20", "ask kev if the raid is on". Left to her
 * model she acted like it had already happened ("dizzy confirmed it's on", "he still hasn't replied
 * to your message"). So she says it to them, in code: only what she was asked to pass on.
 */
import { aboutYou } from "./policy.ts";

export interface PassOn { to: string; how: "remind" | "tell" | "ask"; what: string }
const fold = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const at = (list: string[], random: number) => list[Math.min(list.length - 1, Math.floor(random * list.length))]!;
/** "kev 2026" is kev, "big dog 2026 🏆" is big dog. */
export function calledFor(name: string): string {
  return name.replace(/[^\p{L}\p{M}\p{N}'’._ -]/gu, "").replace(/\s+\d+\s*$/, "").trim().toLowerCase() || name;
}
/** What's left of `text` after a name at its start, or null when it doesn't start with it. */
function after(text: string, name: string): string | null {
  const want = fold(name);
  if (!want || !fold(text).startsWith(want)) return null;
  let n = 0;
  while (n < text.length && fold(text.slice(0, n)).length < want.length) n++;
  while (n < text.length && /\p{M}/u.test(text[n]!)) n++;
  return /^[\p{L}\p{N}]/u.test(text.slice(n)) ? null : text.slice(n);
}

/** What she's asked to pass on and to whom. "what": they left that out. null: it isn't that. */
export function passOn(said: string, botName: string, names: string[], speaker: string): PassOn | "what" | null {
  const own = botName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = said.replace(/[’]/g, "'").replace(/\s+/g, " ").trim()
    .match(new RegExp(`^(?:(?:hey|yo|ok|okay|bro|and|also|please|pls|plz|@?${own}|can|could|will|would|u|you|go|i need you to|i want you to)[\\s,.!]+)*(remind|tell|ask|let)\\s+@?(.+)$`, "iu"));
  if (!m) return null;
  const verb = m[1]!.toLowerCase();
  let to = "", rest = "";
  for (const full of [...names].sort((a, b) => b.length - a.length)) {
    if (fold(full) === fold(speaker) || fold(full) === fold(botName)) continue;
    for (const n of [full, calledFor(full), full.split(/\s+/)[0]!]) {
      const left = n.length > 2 ? after(m[2]!, n) : null;
      if (left !== null) { to = full; rest = left; break; }
    }
    if (to) break;
  }
  if (!to) return null;
  rest = rest.replace(/^[\s,:]+/, "").replace(/[\s,]+(?:for me|please|pls|plz|thanks|thx|ty)[\s.!]*$/i, "").trim();
  if (verb === "let") { if (!/^know\b/i.test(rest)) return null; rest = rest.replace(/^know\s*/i, ""); }
  if (!/[\p{L}\p{N}]/u.test(rest)) return "what";
  if (verb === "ask") return /^(?:if|whether|to|for|about|abt|what|when|where|who|why|how|which|is|are|does|do|did|will|can)\b/i.test(rest) ? { to, how: "ask", what: rest } : null;
  // "remind dizzy who's boss" and "tell dizzy a joke" are hers to answer, not to pass on.
  if (verb === "remind" ? /^(?:of|why|how|what|who|who's|whos|when|where|which|again)\b/i.test(rest)
    : verb === "tell" && !/^(?:to|not to|that|he|he's|hes|she|she's|shes|they|they're|theyre|his|her|their|i|i'm|im|i'll|ill|we|we're|my|the|it's|its|dont|don't|hi|hey|hello|bye|sorry|thanks|thank|happy|good|gm|gn|congrats)\b/i.test(rest)) return null;
  return { to, how: verb === "remind" ? "remind" : "tell", what: rest };
}

/** Said to them about themself: "he owes me 20" -> "you owe them 20", where "them" is whoever asked. */
function toThem(text: string): string {
  const mine = text.replace(/\b(?:i'm|im|i am)\b/gi, "§ are").replace(/\bi was\b/gi, "§ were").replace(/\b(?:i've|ive)\b/gi, "§ have").replace(/\bi'll\b/gi, "§ will").replace(/\bi\b/gi, "§")
    .replace(/\bmyself\b/gi, "§self").replace(/\bmy\b/gi, "§r").replace(/\bmine\b/gi, "§rs").replace(/\bme\b/gi, "§m");
  const about = mine.replace(/\bthey(?:'re|re| are)\b/gi, "she is").replace(/\bthey have\b/gi, "she has").replace(/\bthey\b/gi, "she").replace(/\b(?:their|his)\b/gi, "§§r").replace(/\b(?:them|him)\b/gi, "§§m")
    .replace(/\b(?:he|she)'?s\b/gi, "she's").replace(/\bhe\b/gi, "she").replace(/\bhimself\b/gi, "herself")
    .replace(/\bher\s+(?!(?:to|and|or|for|in|on|at|with|when|if|because|cause|again|now|up|down|off|so|but|from|than|before|after|once|today|rn|a|an|the|that|not)\b)(?=\p{L})/giu, "§§r ");
  return aboutYou(about, "\u0000").replace(/§§r/g, "your").replace(/§§m/g, "you")
    .replace(/§self/g, "themself").replace(/§rs/g, "theirs").replace(/§r/g, "their").replace(/§m/g, "them").replace(/§/g, "they").replace(/\bthey are\b/g, "they're").replace(/^is you\b/i, "are you").replace(/^was you\b/i, "were you").replace(/^does you\b/i, "do you").replace(/\s+/g, " ").trim();
}
/** For "dizzy, call me": told straight, "me" is the name of whoever asked. */
const named = (text: string, who: string) => text.replace(/\b(?:i'm|im)\b/gi, `${who}'s`).replace(/\bmy\b/gi, `${who}'s`).replace(/\b(?:me|i)\b/gi, who);

/** What she says to them. */
export function passedOn(p: PassOn, speaker: string, random = Math.random(), recent: string[] = []): string {
  const n = calledFor(p.to), who = calledFor(speaker), what = p.what.replace(/[\s.]+$/, "");
  const fresh = (lines: string[]) => { const left = lines.filter(l => !recent.includes(l)); return at(left.length ? left : lines, random); };
  const order = what.match(/^(not\s+)?to\s+(.+)$/i);
  if (order) {
    const job = (order[1] ? "dont " : "") + named(order[2]!, who);
    // "dizzy, call ramón" already has the name in it.
    if (job.includes(who)) return fresh([`${n}, ${job}`, `yo ${n}, ${job}`, `${n} go ${job}`]);
    return fresh(p.how === "remind" && !order[1] ? [`${n}, dont forget to ${job}`, `${n} ${who} says dont forget to ${job}`, `yo ${n}, ${job}`, `reminder for ${n}: ${job}`, `${n}. ${job}. ${who} asked me to remind u`]
      : [`${n}, ${job}`, `yo ${n}, ${job}`, `${n} ${who} says ${job}`, `${n}, ${job}. thats from ${who}`, `${n} ${job}, ${who} said so`]);
  }
  if (p.how === "ask") {
    const open = what.match(/^(?:is|are|does|do|did|will|can)\b/i), q = toThem(what);
    if (open) return fresh([`${n}, ${q}`, `yo ${n}, ${q}`, `${n} ${who} wants to know, ${q}`]);
    return fresh(/^(?:for|about|abt)\b/i.test(what) ? [`${n}, ${who}'s asking ${q}`, `yo ${n}, ${who} is asking ${q}`]
      : [`${n}, ${who} wants to know ${q}`, `yo ${n}, ${who}'s asking ${q}`, `${n} ${who} is asking ${q}`]);
  }
  const fact = toThem(what.replace(/^(?:that|about|abt)\s+/i, "")), about = /^(?:about|abt)\b/i.test(what);
  if (/^(?:hi|hey|hello|bye|sorry|thanks|thank|happy|good|gm|gn|congrats)\b/i.test(what)) return fresh([`${n}, ${who} says ${fact}`, `yo ${n}, ${who} says ${fact}`, `${n} ${fact}, from ${who}`]);
  if (about) return fresh([`${n}, ${who} says dont forget about ${fact}`, `${n}, reminder about ${fact} from ${who}`, `yo ${n}, remember ${fact}. ${who} asked`]);
  return fresh(p.how === "remind" ? [`${n}, ${who} says ${fact}`, `${n}, reminder from ${who}: ${fact}`, `yo ${n}, ${who} wants u to remember ${fact}`, `${n} dont forget, ${who} says ${fact}`]
    : [`${n}, ${who} says ${fact}`, `yo ${n}, ${who} says ${fact}`, `${n} ${who} wants u to know ${fact}`]);
}
const WHAT = ["what tho", "ok but what do i say", "u gotta tell me what", "and say what"];
export function askWhat(recent: string[], random = Math.random()): string { const left = WHAT.filter(l => !recent.includes(l)); return at(left.length ? left : WHAT, random); }
const PRIVATE = ["i dont pass stuff on from here, say it in the server", "what u say here stays here. tell me in the server and ill say it", "gotta ask me that in the server, i keep this private"];
/** Asked in a DM: what's said there never comes up in the server. */
export function notFromHere(recent: string[], random = Math.random()): string { const left = PRIVATE.filter(l => !recent.includes(l)); return at(left.length ? left : PRIVATE, random); }

// ---- When "her" is Asa ----

export const SHE = /\b(?:she|her|she['’]?s|herself)\b/i;
const A_WOMAN = /\b(?:she|her|hers|she['’]?s|sis|sister|mom|mum|mama|mother|girl|girls|gf|girlfriend|wife|ex|aunt|tia|grandma|abuela|daughter|niece|teacher|lady|woman|queen|bitch)\b/i;
const DONE_TO_HER = /\bwhat\s*(?:'?d|did|have|are|were|tf\s+did)?\s*(?:u|you|y'?all|yall|he|they|\p{L}+)\s+(?:do|done|doing|did)\s+(?:to|with)\s+her\b|\b(?:broke|break|ruined|lobotomi[sz]ed?|fixed|fix|made|trained|updated?|nerfed|hacked)\s+her\b|\bwhat(?:'?s|\s+is)?\s+(?:wrong|up|going\s+on|happen(?:ed|ing))\s+(?:with|to)\s+her\b|\bis\s+she\s+(?:ok(?:ay)?|good|alive|broken|real|dumb|stupid|serious|high|drunk|retired)\b/iu;
/** They say "she" or "her" and mean Asa herself, who took it for some other girl ("she's fine, just a fake name i made up"). */
export function meansHerself(o: { said: string; before: string[]; overheard?: boolean; toHerLine?: boolean; tagged?: boolean }, botName: string): boolean {
  // "what did you do to asa" is the same question.
  const own = botName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (DONE_TO_HER.test(o.said.replace(new RegExp(`\\b(to|with|broke|fixed|ruined|hacked|made)\\s+@?${own}\\b`, "i"), "$1 her")) && !SHE.test(o.said)) return true;
  if (!SHE.test(o.said)) return false;
  if (o.overheard) return true;
  if (/\b(?:bot|ai|claude)\b/i.test(o.said)) return true;
  // "my sister crashed the car": that's who she is.
  const rest = o.said.replace(/\b(?:she|her|hers|she['’]?s|herself)\b/gi, " ");
  if (A_WOMAN.test(rest) || o.before.slice(-8).some(l => A_WOMAN.test(l) && !DONE_TO_HER.test(l) && !new RegExp(`\\b${own}\\b`, "i").test(l))) return false;
  if (DONE_TO_HER.test(o.said)) return !!(o.toHerLine || o.tagged);
  return !!o.toHerLine && !/\b(?:u|you|ur|your)\b/i.test(o.said);
}
/** What they said, the way she should read it: "ramon what did u do to her" -> "what did they do to you". */
export function readAsHerself(said: string, botName: string): string {
  const u = /\b(?:u|you|ya|y'?all)\b/i.test(said);
  const others = u ? said.replace(/\b(?:u|you|ya|y'?all)\b/gi, "they").replace(/^\W*@?[\p{L}\p{N}]+[\s,]+(?=(?:what|who|why|how|did)\b)/iu, m => /^\W*(?:so|but|wait|bro|yo|lol|ok|and|like)\b/i.test(m) ? m : "") : said;
  return aboutYou(others, botName);
}
/** "she's just a bot with a will of her own" -> "i'm just a bot with a will of my own". */
export function asMyself(text: string): string {
  return text.replace(/\bherself\b/gi, "myself").replace(/\bshe['’]?s\s+(been|got|had|gone|seen|done)\b/gi, "i've $1").replace(/\bshe['’]?s\b/gi, "i'm").replace(/\bshe\s+is(n['’]?t)?\b/gi, (_, not) => not ? "i'm not" : "i am")
    .replace(/\bshe\s+has(n['’]?t)?\b/gi, (_, not) => not ? "i haven't" : "i have").replace(/\bshe\s+does(n['’]?t)?\b/gi, (_, not) => not ? "i don't" : "i do")
    .replace(/\bshe\s+((?:just|still|always|never|only|really|probably|literally)\s+)?(\p{L}{2,}[^s\W])s\b/giu, (_, how = "", verb) => `i ${how}${verb}`).replace(/\bshe\b/gi, "i")
    .replace(/\bher\b(?=\s*(?:[.,!?;:)]|$)|\s+(?:to|and|or|for|in|on|at|with|like|when|if|because|cause|again|now|up|down|off|alone|more|too|so|but|from|than|before|after|since|once|today|rn|every|all|a|an|the|that|not)\b)/gi, "me").replace(/\bhers\b/gi, "mine").replace(/\bher\b/gi, "my");
}
