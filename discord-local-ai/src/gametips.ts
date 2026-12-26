/**
 * How to do something in a game, from the game's own wiki. From memory her model gives tips that are
 * years old or made up ("diamonds are at y 15"), and it never asks to look one up, so the code does:
 * a short question to the model names the game and the thing, and the wiki's public search does the rest.
 */
import { deadlockTips } from "./deadlock.ts";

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

/** The parts of a wiki page that say how: sections about fighting, finding and doing, not its story. */
export function tipsFrom(html: string, about: string, max = 1500): string {
  const text = html
    .replace(/<(script|style|table|figure|sup|nav|aside)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<h([2-5])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, n: string, h: string) => `\n§${n}${h.replace(/<[^>]+>/g, "").replace(/\[.*?\]/g, "").trim()}\n`)
    .replace(/<\/(?:p|li|dd|div|tr)>|<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(+n)).replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"");
  const want = new Set((about.toLowerCase().match(/[a-z]{4,}/g) || []).map(w => w.slice(0, 5)));
  const same = (t: string) => (t.toLowerCase().match(/[a-z]{4,}/g) || []).filter(w => want.has(w.slice(0, 5))).length;
  let above = "", heading = "", at = 0;
  const parts: { at: number; line: string; score: number }[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.replace(/\[\d+\]/g, "").replace(/\s+/g, " ").trim();
    if (line.startsWith("§")) { heading = line.slice(2); if (line[1] === "2") above = heading; continue; }
    at++;
    if (line.length < 45 || SKIP.test(heading) || SKIP.test(above) || /^["“'«]|^this section|[-–—]\s*[A-Z][\w ]{2,30}$/.test(line) || /^(?:main article|see also|for )/i.test(line)) continue;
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
  return r.json() as Promise<Record<string, any>>;
};
async function readWiki(api: string, page: string, said: string, signal: AbortSignal): Promise<{ title: string; tips: string } | null> {
  const found = await json(`${api}?action=query&list=search&format=json&srlimit=5&srsearch=${encodeURIComponent(page)}`, signal);
  const titles = ((found.query?.search || []) as { title: string }[]).map(s => s.title);
  const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9 ]/g, "").replace(/s\b/g, "").trim();
  const best = titles.find(t => norm(t) === norm(page)) ?? titles.find(t => norm(t).includes(norm(page)) && !t.includes("/")) ?? titles.find(t => norm(page).split(" ").some(w => w.length > 3 && norm(t).split(" ").includes(w)));
  if (!best) return null;
  const parsed = await json(`${api}?action=parse&format=json&redirects=1&prop=text&disableeditsection=1&page=${encodeURIComponent(best)}`, signal);
  const tips = tipsFrom(parsed.parse?.text?.["*"] || "", page + " " + said);
  return tips.length > 200 ? { title: best, tips } : null;
}

/** It's about a game and there's nothing to read: told not to, her model still makes tips up, so she says so instead. */
const NO_TIP = ["no clue, i looked it up and got nothing", "couldn't find anything on that one, somebody in here has to know", "looked it up and came back empty, ask someone who actually plays it", "nothing i found covers that and i'm not gonna make something up",
  "that one beats me, i checked and there's nothing", "wish i knew, the wiki was no help", "i got nothing on that, and yeah i looked", "not a clue. if you figure it out tell me"];
export function noTip(recent: string[], random = Math.random()): string {
  const fresh = NO_TIP.filter(l => !recent.includes(l)), from = fresh.length ? fresh : NO_TIP;
  return from[Math.min(from.length - 1, Math.floor(random * from.length))]!;
}

/** Ready to say as it is, or facts for the prompt. Both empty when it isn't about a game. */
export interface Tips { ready: string; facts: string }
export async function gameTips(said: string, before: string[], recent: string[], ask: Ask, signal?: AbortSignal): Promise<Tips> {
  const none = { ready: "", facts: "" };
  if (!maybeGameTip(said) || process.env.WEB_SEARCH === "false") return none;
  const known: [string, string] | null = /\bdeadlock\b/i.test(said) ? ["Deadlock", ""] : null;
  const topic = known ?? parseTopic(await ask(NAME_IT, (before.length ? `Said just before: ${before.slice(-3).join(" / ").slice(-300)}\n` : "") + `The question: ${said}`).catch(() => ""));
  if (!topic) return none;
  const [game, page] = topic, limit = AbortSignal.timeout(6000), sig = signal ? AbortSignal.any([signal, limit]) : limit, nothing = () => ({ ready: noTip(recent), facts: "" });
  if (/^deadlock\b/i.test(game)) {
    const found = await deadlockTips(said.replace(/\bdeadlock\b/gi, " ") + " " + page, sig).catch(() => none);
    if (found.ready) return found;
    return found.facts ? { ready: "", facts: `\nAbout Deadlock, from this month's matches. Your answer has to come from this, not from memory: name the few items or heroes that help most with what they asked, and no others.\n${found.facts}` } : nothing();
  }
  const read = (await Promise.all(wikisFor(game).map(api => readWiki(api, page, said, sig).catch(() => null)))).find(Boolean);
  if (!read) return nothing();
  return { ready: "", facts: `\nFrom the ${game} wiki page "${read.title}". Your tip has to come from this, not from memory: pick the one or two things that help most with what they asked, exact numbers and names included, and add nothing of your own.\n${read.tips}` };
}
