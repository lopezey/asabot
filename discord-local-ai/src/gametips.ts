/**
 * How to do something in a game, from the game's own wiki. From memory her model gives tips that are
 * years old or made up ("diamonds are at y 15"), and it never asks to look one up, so the code does:
 * a short question to the model names the game and the thing, and the wiki's public search does the rest.
 */
import { deadlockTips } from "./deadlock.ts";
import { inTime } from "./net.ts";

const UA = { "User-Agent": "AsaDiscordBot/1.0 (personal Discord bot)" };
export type Ask = (system: string, user: string) => Promise<string>;

/** "how do i beat", "best build for", "where do i find": the kind of question a wiki answers. */
const HOW_TO = /\bhow\s+(?:do|does|can|should|would|to|tf|the\s+(?:hell|fuck))\b|\bwhere\s+(?:do|can|is|are|to)\b|\b(?:best|good|better|meta)\s+(?:\w+\s+){0,2}(?:way|build|weapon|gun|deck|team|comp|class|loadout|item|items|armor|starter|spot|place|level|strat|strategy|setup|counter|perk|perks)\b|\bwhat\s+(?:build|weapon|class|level|armor|item|items|deck)\b|\b(?:tips|help)\s+(?:for|on|with|against)\b|\bstuck\s+(?:on|at|in)\b|\bkeep\s+(?:dying|losing)\b|\bcounters?\b|\bwhat\s+(?:should|do|can|would)\s+(?:i|we|u|you)\s+(?:build|buy|run|level|max|upgrade)\b|\bwhat\s+(?:does|do)\s+.{2,40}\s+do\s+in\b|\b(?:what|who)\s+(?:beats?|counters?|is\s+good\s+(?:against|vs))\b/i;
/** Things around the house, work and people aren't on a game wiki. */
const NOT_GAME = /\b(?:my\s+(?:boss|mom|dad|ex|girl|gf|bf|wife|husband|landlord|teacher|phone|wifi|router|pc|laptop|car|skin|hair|resume|dog|cat)|resume|job|interview|recipe|cook|fry|boil|bake|rice|egg|eggs|stain|laundry|taxes|rent|weather|sleep|date|marry|math|spell|tip)\b/i;

export function maybeGameTip(said: string): boolean {
  return said.length <= 300 && HOW_TO.test(said) && !NOT_GAME.test(said);
}

const NAME_IT = "Someone in a chat asks a question. If it's about playing a video game, write only: full name of the game | the boss, item, character, place or enemy it's about, as its page on the game's wiki is called. No game is said but it's clearly from one: name that game. If it isn't about playing a video game, or you can't tell which game, write only: NO";

/** [game, page], or null when it isn't about a game. */
export function parseTopic(raw: string): [string, string] | null {
  const m = raw.trim().split("\n")[0]!.match(/^["'*]*([^|]{2,50}?)\s*\|\s*([^|]{2,60}?)["'*.]*$/);
  return m && !/^no\b/i.test(m[1]!) ? [m[1]!.trim(), m[2]!.trim()] : null;
}

/** Wikis that aren't at the usual address. Stardew Valley's and Deadlock's own ones don't let programs read them. */
const WIKIS: [RegExp, string][] = [
  [/^minecraft/i, "https://minecraft.wiki/api.php"], [/^terraria/i, "https://terraria.wiki.gg/api.php"], [/^palworld/i, "https://palworld.wiki.gg/api.php"],
  [/^league of legends/i, "https://wiki.leagueoflegends.com/en-us/api.php"], [/^baldur'?s gate/i, "https://bg3.wiki/w/api.php"], [/^balatro/i, "https://balatrowiki.org/api.php"],
  [/^hollow knight|^silksong/i, "https://hollowknight.fandom.com/api.php"], [/\bzelda\b/i, "https://zelda.fandom.com/api.php"], [/^dark souls/i, "https://darksouls.fandom.com/api.php"],
  [/^pok[eé]mon/i, "https://bulbapedia.bulbagarden.net/w/api.php"], [/^overwatch/i, "https://overwatch.fandom.com/api.php"], [/^counter-?strike/i, "https://counterstrike.fandom.com/api.php"]
];
export function wikisFor(game: string): string[] {
  const known = WIKIS.find(([re]) => re.test(game))?.[1];
  if (known) return [known];
  const slug = game.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
  return slug.length > 2 ? [`https://${slug}.fandom.com/api.php`, `https://${slug}.wiki.gg/api.php`] : [];
}

const SKIP = /\b(?:lore|trivia|dialogue|history|gallery|references|see also|navigation|external|achievements?|advancements?|quotes|sounds?|data values|issues|videos?|nomenclature|background|notes and|appearances|screenshots|merchandise|cosmetics|development|unused)\b/i;
const USEFUL = /\b(?:strateg\w*|tips?|combat|boss fight|phase|moveset|attacks?|obtain\w*|acquisition|how to|location|generation|distribution|summon\w*|counter\w*|weakness\w*|walkthrough|navigation of|themes and navigation|puzzles?|behaviou?r|usage|build|farming|mining|spawn\w*|abilit\w*)\b/i;
const ADVICE = /\b(?:dodge|avoid|weak|vulnerable|best|recommend\w*|should|level|layer|y\s*=|most common|optimal|effective|useful|punish|safe|parry|roll|jump|stagger|resist\w*|immune|requires?|need|found|drops?|craft\w*|highest|chance)\b/gi;

const FIGHT = /\b(?:beat|kill|defeat|fight|cheese|survive|(?:stuck|dying|losing)\s+(?:on|to|against))\b/i;
/** When it shows up and what it drops don't help anyone beat it. */
const NOT_THE_FIGHT = /\b(?:summon\w*|spawn\w*|drops|loot|rewards?|farming)\b/i, NO_HELP = /transcluded|conditions|countdown|making money|\bsold\b|\bcan be summoned\b|\bdrops (?:either|\d)/i;
/** Some wikis keep how to beat a boss on a page of its own, linked from the boss's page. */
export function strategyPage(html: string, title: string): string | null {
  const boss = title.toLowerCase().split(",")[0]!.replace(/\s+/g, "_");
  for (const [, link] of html.matchAll(/href="[^"]*?\/([^"\/?#]*strateg[^"\/?#]*)"/gi)) {
    let page = link!;
    try { page = decodeURIComponent(link!); } catch { /* as it is */ }
    if (page.toLowerCase().includes(boss)) return page.replace(/_/g, " ");
  }
  return null;
}

/** The parts of a wiki page that say how: sections about fighting, finding and doing, not its story. */
export function tipsFrom(html: string, about: string, max = 1500): string {
  const text = html
    .replace(/<(script|style|table|figure|sup|nav|aside)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<h([2-5])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, n: string, h: string) => `\n§${n}${h.replace(/<[^>]+>/g, "").replace(/\[.*?\]/g, "").trim()}\n`)
    .replace(/<\/(?:p|li|dd|div|tr)>|<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(+n)).replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"");
  const want = new Set((about.toLowerCase().match(/[a-z]{4,}/g) || []).map(w => w.slice(0, 5)));
  const same = (t: string) => (t.toLowerCase().match(/[a-z]{4,}/g) || []).filter(w => want.has(w.slice(0, 5))).length;
  const fight = FIGHT.test(about);
  let above = "", heading = "", at = 0;
  const parts: { at: number; line: string; score: number }[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.replace(/\[\d+\]/g, "").replace(/\s+/g, " ").trim();
    if (line.startsWith("§")) { heading = line.slice(2); if (line[1] === "2") above = heading; continue; }
    at++;
    if (line.length < 45 || SKIP.test(heading) || SKIP.test(above) || /^["“'«]|^this section|[-–—]\s*[A-Z][\w ]{2,30}$/.test(line) || /^(?:main article|see also|for )/i.test(line)) continue;
    if (fight && (NOT_THE_FIGHT.test(heading) || NO_HELP.test(line))) continue;
    const score = (USEFUL.test(heading) || USEFUL.test(above) ? 3 : 0) + Math.min(4, (line.match(ADVICE) || []).length) + Math.min(3, same(line)) + (same(heading) ? 4 : 0);
    if (!parts.some(p => p.line === line.slice(0, 420))) parts.push({ at, line: line.slice(0, 420), score });
  }
  const picked: typeof parts = [];
  let used = 0;
  const good = parts.filter(p => p.score >= 3), enough = good.reduce((n, p) => n + p.line.length, 0) > 500;
  for (const p of (enough ? good : parts).sort((a, b) => b.score - a.score || a.at - b.at)) {
    if (used + p.line.length > max) continue;
    picked.push(p); used += p.line.length;
  }
  return picked.sort((a, b) => a.at - b.at).map(p => "- " + p.line).join("\n");
}

const json = async (url: string, signal: AbortSignal) => {
  const r = await fetch(url, { headers: UA, signal });
  if (!r.ok) throw Error("HTTP " + r.status);
  return inTime(signal, r.json() as Promise<Record<string, any>>);
};
const FIND = /\b(?:find|get|farm|where|mine|obtain)\b/i;
/** "obtained by smelting ancient debris", "dropped by slimes": where to look is on that page, not this one. */
export function comesFrom(tips: string, title: string): string | null {
  const m = tips.match(/\b(?:obtained\s+(?:by|from)\s+(?:smelting|mining|killing|defeating|breaking)|by\s+smelting|(?:commonly\s+)?dropped\s+by|drops\s+from)\s+(?:an?\s+|the\s+)?([a-z][a-z' -]{2,28}?)(?=\s*(?:[,.;(]|$|\b(?:in|when|with|or|and|used|upon|at|on|which|that)\b))/im)?.[1]?.trim();
  return m && !title.toLowerCase().includes(m.toLowerCase()) && !/^(?:it|them|this|these|other|any|all|players?|enemies|mobs)\b/i.test(m) ? m : null;
}
async function readWiki(api: string, page: string, said: string, signal: AbortSignal): Promise<{ title: string; tips: string } | null> {
  const found = await json(`${api}?action=query&list=search&format=json&srlimit=5&srsearch=${encodeURIComponent(page)}`, signal);
  const titles = ((found.query?.search || []) as { title: string }[]).map(s => s.title);
  const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/s\b/g, "").trim();
  const best = titles.find(t => norm(t) === norm(page)) ?? titles.find(t => norm(t).includes(norm(page)) && !t.includes("/")) ?? titles.find(t => norm(page).split(" ").some(w => w.length > 3 && norm(t).split(" ").includes(w)));
  if (!best) return null;
  const parsed = await json(`${api}?action=parse&format=json&redirects=1&prop=text&disableeditsection=1&page=${encodeURIComponent(best)}`, signal);
  const html: string = parsed.parse?.text?.["*"] || "", guide = FIGHT.test(said) ? strategyPage(html, best) : null;
  if (guide) {
    const more = await json(`${api}?action=parse&format=json&redirects=1&prop=text&disableeditsection=1&page=${encodeURIComponent(guide)}`, signal).catch(() => null);
    const how = tipsFrom(more?.parse?.text?.["*"] || "", page + " " + said, 1000), does = tipsFrom(html, page + " " + said, 800);
    if (how.length > 200) return { title: best, tips: [...new Set(`${does}\n${how}`.split("\n"))].filter(Boolean).join("\n") };
  }
  const tips = tipsFrom(html, page + " " + said);
  return tips.length > 200 ? { title: best, tips } : null;
}

/** It's about a game and there's nothing to read: told not to, her model still makes tips up, so she says so instead. */
const NO_TIP = ["no clue, i looked it up and got nothing", "couldn't find anything on that one, somebody in here has to know", "looked it up and came back empty, ask someone who actually plays it", "nothing i found covers that and i'm not gonna make something up",
  "that one beats me, i checked and there's nothing", "wish i knew, the wiki was no help", "i got nothing on that, and yeah i looked", "not a clue. if you figure it out tell me"];
export function noTip(recent: string[], random = Math.random()): string {
  const fresh = NO_TIP.filter(l => !recent.includes(l)), from = fresh.length ? fresh : NO_TIP;
  return from[Math.min(from.length - 1, Math.floor(random * from.length))]!;
}

const COMMON = new Set("bring keep make sure dont don't then when with your from until before after them they that this have into just while also where want need gets good fast time back more most once stay start against around through first best really always never even like over only each some down build least apart enough every other about might will really plus using lots".split(" "));
const stems = (t: string) => (t.toLowerCase().replace(/[’]/g, "'").match(/[a-z']{4,}/g) || []).filter(w => !COMMON.has(w)).map(w => w.replace(/(?:ing|ies|ed|es|s)$/, "").slice(0, 6));
const STANDS = /^(?:(?:and|then|so|but|also|just|always|only)\s+)*(?:you|it|the|she|he|they|its|his|her|their|there|that's|use|bring|dodge|keep|stay|wait|hit|focus|get|make|mine|dig|look|don'?t|do|heal|avoid|run|take|go|kill|fight|start|stand|attack|aim|craft|smelt|level|equip|put|find|try|watch|jump|roll|parry|block|build|buy|save|never|once|if|when|after|until|have|need|check|catch|breed|farm|talk|beat|throw|drop|let|move|be)\b/i;
/** "Netherite Ingot" for someone who only said netherite: the page they mean is the plain one. */
export function asTheySaidIt(page: string, said: string): string {
  const low = said.toLowerCase(), words = page.split(/\s+/);
  if (low.includes(page.toLowerCase()) || /\bore$/i.test(page)) return page;
  let n = 0;
  while (n < words.length && new RegExp(`\\b${words[n]!.replace(/[^\p{L}\p{N}]/gu, "")}\\b`, "iu").test(low)) n++;
  return n && words.slice(0, n).join(" ").length > 4 ? words.slice(0, n).join(" ").replace(/,$/, "") : page;
}
/**
 * Only the parts of her tip that are on the wiki page: told to stick to it, she still added what she
 * remembered ("dig at y-level 12", on a page without a single level). "" when nothing is left.
 */
export function fromPage(tip: string, facts: string, said: string): string {
  const known = (facts + " " + said).replace(/\b(?=[IVX]{1,5}\b)(X{0,2})(IX|IV|V?I{0,3})\b/g, (r, x: string, rest: string) => `${r} ${x.length * 10 + ({ IX: 9, IV: 4 }[rest] ?? (rest.startsWith("V") ? 4 : 0) + rest.length)}`), numbers = new Set(known.match(/\d+(?:\.\d+)?/g) || []), page = new Set(stems(known));
  const holds = (part: string) => {
    if ((part.match(/\d+(?:\.\d+)?/g) || []).some(n => !numbers.has(n))) return false;
    // A line someone says in the game isn't a tip.
    if (/["“”]/.test(part)) return false;
    const words = [...new Set(stems(part))], new_ = words.filter(w => !page.has(w)).length;
    return words.length < 2 || (new_ < 2 && new_ / words.length <= 0.5);
  };
  const sentences = tip.split(/(?<=[^\d][.!?])\s+|\n+/).map(s => {
    // Commas, dashes and "and" + a new instruction split it into claims that can each go.
    const parts = s.split(/(,\s+(?:and\s+|then\s+|so\s+|but\s+)?|\s*[—–]\s*|\s+and\s+(?=(?:use|bring|dodge|keep|stay|wait|hit|focus|get|make|mine|dig|look|don'?t|heal|avoid|run|take|go)\b))/i);
    const kept = parts.map((p, i) => i % 2 === 0 && holds(p));
    // "after it transforms," needs what came after it.
    for (let i = parts.length - 1 - (parts.length - 1) % 2; i >= 0; i -= 2) if (/^(?:after|when|once|if|while|before|in\s+phase|during)\b/i.test(parts[i]!) && i + 2 < parts.length && !kept[i + 2]) kept[i] = false;
    // What's left after a cut has to stand on its own: "with good gear" doesn't.
    for (let i = 2; i < parts.length; i += 2) if (kept[i] && !kept[i - 2] && !STANDS.test(parts[i]!)) kept[i] = false;
    let out = "";
    for (let i = 0; i < parts.length; i += 2) if (kept[i]) out += (out ? parts[i - 1] ?? " " : "") + parts[i]!;
    return out.trim().replace(/([^.!?])$/, "$1" + (/[.!?]$/.test(s) ? s.at(-1) : ""));
  }).filter(s => s.split(/\s+/).length > 2);
  return sentences.join(" ").replace(/^(?:and|then|so|but)\s+/i, "").trim();
}

/** For a second try: only the lines of the page that help most, to say in her own words. Given the whole page again she filled it in from memory again. */
export function sayThis(page: string, said: string): string {
  const lines = page.split("\n").filter(l => l.startsWith("- ")).map((line, at) => ({ line, at, n: new Set((line.match(ADVICE) || []).map(w => w.toLowerCase())).size - (line.length > 330 ? 1 : 0) }));
  const best = lines.sort((a, b) => b.n - a.n || a.at - b.at).slice(0, 3).sort((a, b) => a.at - b.at).map(l => l.line.slice(0, 330));
  return `A friend asked: ${said}\nTell them what these notes say that helps most, in one or two short sentences, the way you'd type it to a friend: lowercase, plain words. Keep the names and numbers as they are. Only what's in the notes: nothing else, even if you know more.\n${best.join("\n")}`;
}

/** Ready to say as it is, or facts for the prompt. Both empty when it isn't about a game. */
export interface Tips { ready: string; facts: string; /** What the wiki says, to hold her tip against. */ page?: string }
export async function gameTips(said: string, before: string[], recent: string[], ask: Ask, signal?: AbortSignal): Promise<Tips> {
  const none = { ready: "", facts: "" };
  if (!maybeGameTip(said) || process.env.WEB_SEARCH === "false") return none;
  const known: [string, string] | null = /\bdeadlock\b/i.test(said) ? ["Deadlock", ""] : null;
  const topic = known ?? parseTopic(await ask(NAME_IT, (before.length ? `Said just before: ${before.slice(-3).join(" / ").slice(-300)}\n` : "") + `The question: ${said}`).catch(() => ""));
  if (!topic) return none;
  const [game] = topic, page = asTheySaidIt(topic[1], said), limit = AbortSignal.timeout(6000), sig = signal ? AbortSignal.any([signal, limit]) : limit, nothing = () => ({ ready: noTip(recent), facts: "" });
  if (/^deadlock\b/i.test(game)) {
    const found = await deadlockTips(said.replace(/\bdeadlock\b/gi, " ") + " " + page, sig).catch(() => none);
    if (found.ready) return found;
    return found.facts ? { ready: "", facts: `\nAbout Deadlock, from this month's matches. Your answer has to come from this, not from memory: name the few items or heroes that help most with what they asked, and no others.\n${found.facts}` } : nothing();
  }
  const read = (await Promise.all(wikisFor(game).map(async api => {
    const first = await readWiki(api, page, said, sig).catch(() => null), source = first && FIND.test(said) ? comesFrom(first.tips, first.title) : null;
    const more = source ? await readWiki(api, source, said + " " + source, sig).catch(() => null) : null;
    return first && more && more.title !== first.title ? { title: `${first.title} and ${more.title}`, tips: `${first.tips.slice(0, 600).replace(/\n[^\n]*$/, "")}\n${more.title}:\n${more.tips.slice(0, 1100).replace(/\n[^\n]*$/, "")}` } : first;
  }))).find(Boolean);
  if (!read) return nothing();
  return { ready: "", facts: `\nFrom the ${game} wiki page "${read.title}". Your tip has to come from this, not from memory: pick the one or two things that help most with what they asked, with their exact numbers and names, and add nothing of your own. If a number they'd want isn't here, leave it out.\n${read.tips}`, page: read.title + "\n" + read.tips };
}
