/**
 * What's in a game's newest patch, from the people who make it: Steam's announcements, Riot's and
 * Blizzard's patch pages. A web search only gives headlines, and from those she made up the changes.
 */
import { pickSteamApp } from "./search.ts";
import { inTime } from "./net.ts";

const UA = { "User-Agent": "AsaDiscordBot/1.0 (personal Discord bot)" };
const BROWSER_UA = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml"
};
/** How much of the notes she's shown. A server without a graphics card reads about 100 of these letters a second. */
const SHOWN = 1500;

export interface PatchNotes {
  game: string; title: string; date: string; text: string;
  /** Where to read them. */
  url?: string;
  /** Only a line or two on its own: a hotfix nobody needs to be told about. */
  tiny?: boolean;
  /** The game's own news, not patch notes: it says what's new, not what was nerfed. */
  news?: boolean;
}

// "any updates on dinner" isn't about a game, so "update" needs a "new" or "latest" with it, or a game we know.
const PATCH_WORD = /\b(?:patch(?:es|\s*notes)?|hotfix(?:es)?|balance\s+changes?|change\s*log|nerf(?:s|ed|ing)?|buff(?:s|ed|ing)?|(?:new|newest|latest|last|recent|today'?s)\s+(?:[\p{L}\p{N}'’&:.-]+\s+){0,4}?updates?(?!\s+(?:on|about|from)))\b/iu;
// "this patch is ass" and "i think they nerfed me" aren't questions.
const ASKS = /\?|^(?:asa[,\s]+|yo[,\s]+|hey[,\s]+)*(?:is|are|was|have|any)\b|\b(?:what|whats|what's|which|did|does|how|hows|thoughts|opinion|tell|explain|summarize|any\s+new|(?:you|u|ya|we)\s+(?:think|seen?|read))\b/i;
/** A question about what a patch did, or what she makes of it. */
export function asksAboutPatch(said: string): boolean {
  return ASKS.test(said) && (PATCH_WORD.test(said) || (/\bupdates?\b/i.test(said) && NICKNAMES.some(([re]) => re.test(said))));
}
/** Clearly about a game's patch even when no game turned up ("did kev get nerfed" isn't). */
export function surelyPatch(said: string): boolean {
  return /\bpatch\s*notes\b|\b(?:did|have)\s+(?:they|riot|valve|blizzard)\b.*\b(?:nerf|buff)/i.test(said) || /\b(?:new|newest|latest|last|recent|this|the|today'?s)\s+(?:[\p{L}\p{N}'’&:.-]+\s+){0,4}?(?:patch|hotfix|balance\s+changes?)\b/iu.test(said) ||
    (/\b(?:game|minecraft|fortnite|roblox|gta)\b/i.test(said) || /\b(?:what|whats|what's)\s+(?:is\s+)?(?:new|chang\w*|(?:did\s+they\s+)?add\w*)\b/i.test(said)) && PATCH_WORD.test(said);
}

const NICKNAMES: [RegExp, string][] = [
  [/\btf2\b/i, "team fortress 2"], [/\bcs\s?2\b|\bcounter[- ]?strike\b/i, "counter-strike 2"], [/\b(?:marvel\s+)?rivals\b/i, "marvel rivals"],
  [/\bapex\b/i, "apex legends"], [/\bow\s?2?\b|\boverwatch(?:\s+2)?\b/i, "overwatch"], [/\bvalo?\b|\bvalorant\b/i, "valorant"],
  [/\bleague(?:\s+of\s+legends)?\b|\blol\s+patch\b/i, "league of legends"], [/\bdota\s?2?\b/i, "dota 2"], [/\bhelldivers\b/i, "helldivers 2"], [/\br6\b|\bsiege\b/i, "rainbow six siege"]
];
const PAGES: Record<string, { list: string; link?: RegExp }> = {
  valorant: { list: "https://playvalorant.com/en-us/news/tags/patch-notes/", link: /\/en-us\/news\/game-updates\/valorant-patch-notes-[\w-]+/ },
  "league of legends": { list: "https://www.leagueoflegends.com/en-us/news/tags/patch-notes/", link: /\/en-us\/news\/game-updates\/league-of-legends-patch-[\w-]*notes[\w-]*/ },
  overwatch: { list: "https://overwatch.blizzard.com/en-us/news/patch-notes/" }
};
const NOT_A_GAME = new Set(("what whats what's which who whos did do does done any is are was were how hows have has had seen see saw thoughts think thinking opinion tell explain summarize give read about about the a an this that these those " +
  "it its it's in on of for from to with and or at by u ur you your yo hey bro dude man i me my we us our they them their he she his her new newest latest last recent today todays yesterday just really actually even still " +
  "patch patches notes note update updates updated hotfix hotfixes balance change changes changed changelog nerf nerfs nerfed nerfing buff buffs buffed buffing rework reworks reworked get got getting drop dropped came come out " +
  "good bad mid ass trash fire peak worth fun shit game games there here going happened happening like love hate not no yes lol lmao fr rn tho though so up down guys anyone finally again be been asa").split(" "));

const words = (text: string) => text.toLowerCase().replace(/[’]/g, "'").match(/[\p{L}\p{N}'-]+/gu) || [];

/** What could be the game's name, best guess first. */
export function gameGuesses(said: string): string[] {
  const nick = NICKNAMES.find(([re]) => re.test(said))?.[1];
  if (nick) return [nick];
  const left = words(said).map(w => NOT_A_GAME.has(w) || NOT_A_GAME.has(w.replace(/'s$/, "")) ? "|" : w).join(" ").split("|").map(s => s.trim()).filter(s => s.length > 2);
  // "did they nerf haze in deadlock": what comes after "in" is the game.
  const after = left.filter(s => new RegExp("\\b(?:in|for|on|of|new|latest)\\s+" + s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i").test(said));
  return [...new Set([...after, ...left])].slice(0, 3);
}

/** A patch question with nothing in it that could be a game. */
export function patchOfWhat(said: string): boolean {
  return asksAboutPatch(said) && surelyPatch(said) && !gameGuesses(said).length;
}

async function get(url: string, signal: AbortSignal, headers: Record<string, string> = UA): Promise<string> {
  const r = await fetch(url, { headers, signal });
  if (!r.ok) throw Error("HTTP " + r.status);
  return inTime(signal, r.text());
}
function plain(html: string): string {
  return html
    .replace(/<(script|style|noscript|nav|header|footer|svg)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/?(?:li|p|h\d|div|br|ul|tr)\b[^>]*>/gi, "\n").replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;|&#39;|&apos;|&rsquo;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, "&")
    .replace(/[ \t\u00a0]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
}
/** Steam writes its announcements in its own [b]markup[/b]. */
export function steamText(contents: string): string {
  return plain(contents.replace(/\{STEAM_CLAN(?:_LOC)?_IMAGE\}\S*/g, " ").replace(/\[\/?(?:p|list|olist|h\d|\*|tr)(?:[ =][^\]]*)?\]/gi, "\n").replace(/\[\/?[a-z0-9*]+(?:[ =][^\]]*)?\]/gi, " ").replace(/\\([[\]])/g, "$1").replace(/https?:\/\/\S+/g, " "));
}

interface SteamItem { gid?: string; title?: string; date?: number; contents?: string }
/** The newest announcement that is patch notes; a tiny hotfix comes with the one before it. */
export function newestPatch(game: string, items: SteamItem[]): PatchNotes | null {
  const isPatch = (n: SteamItem) => /\b(?:patch|update[ds]?|hotfix|notes|version|balance|change\s?log)\b|\b\d+\.\d+\.\d+\b/i.test(n.title || "") && !/\b(?:dev(?:eloper)?\s+(?:blog|vision)|anti-?cheat|sale)\b/i.test(n.title || "");
  const patches = items.filter(n => n.contents && isPatch(n)).map(n => ({ ...(n.gid ? { url: n.gid } : {}), title: n.title!, date: new Date((n.date || 0) * 1000).toISOString().slice(0, 10), text: steamText(n.contents!) }));
  const [first, second] = patches;
  if (!first) return null;
  if (first.text.length < 400 && second) return { game, tiny: true, ...(first.url ? { url: first.url } : {}), title: `${first.title}, and before it ${second.title} (${second.date})`, date: first.date, text: first.text + "\n" + second.title + ":\n" + second.text };
  return { game, ...first, ...(first.text.length < 400 ? { tiny: true } : {}) };
}

/** The part of the notes a question is about: around what they named, or else the first changes. */
export function relevantPart(notes: PatchNotes, said: string): { text: string; named: string[]; missing: string[] } {
  const game = new Set(words(notes.game)), text = notes.text, low = text.toLowerCase();
  const asked = [...new Set(words(said))].filter(w => w.length > 2 && !NOT_A_GAME.has(w) && !game.has(w) && !NICKNAMES.some(([re]) => re.test(w)));
  const named = asked.filter(w => new RegExp("\\b" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b").test(low)), missing = asked.filter(w => !named.includes(w));
  if (named.length) {
    const lines = text.split("\n"), keep = new Set<number>(), has = (l: string) => named.some(w => l.toLowerCase().includes(w));
    // Its own section ("Vayne", then what changed) says more than a mention in the introduction.
    const own = lines.map((l, i) => has(l) && l.length < 40 ? i : -1).filter(i => i >= 0);
    for (const i of own) for (let j = i; j <= i + 7; j++) keep.add(j);
    if (!own.length) lines.forEach((l, i) => { if (has(l)) for (let j = Math.max(0, i - 1); j <= i + 1; j++) keep.add(j); });
    return { text: lines.filter((_, i) => keep.has(i)).join("\n").slice(0, SHOWN), named, missing };
  }
  // Greetings and dates come first; the changes start at the first line that says what something went from and to.
  const at = text.search(/\n[^\n]*\b(?:increased|reduced|decreased|fixed|added|removed|now|changed\s+from|no\s+longer|buff\w*|nerf\w*)\b/i);
  return { text: text.slice(at > SHOWN / 2 ? Math.max(0, text.lastIndexOf("\n", at - 120)) : 0).trim().slice(0, SHOWN), named, missing };
}

async function fromPage(game: string, signal: AbortSignal): Promise<PatchNotes | null> {
  const page = PAGES[game]!;
  let html = await get(page.list, signal, BROWSER_UA), url = page.list;
  if (page.link) {
    const link = html.match(page.link)?.[0];
    if (!link) return null;
    url = new URL(link, page.list).href;
    html = await get(url, signal, BROWSER_UA);
  }
  html = html.match(/<main\b[\s\S]*<\/main>/i)?.[0] || html;
  let title = plain(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || "").slice(0, 120), text = plain(html);
  if (!page.link) {
    // Blizzard keeps the whole month on one page.
    const parts = html.split(/(?=<h3[^>]*PatchNotes-patchTitle)/i).slice(1);
    const own = parts.find(p => /retail/i.test(p.slice(0, 200))) || parts[0];
    if (!own) return null;
    title = plain(own.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i)?.[1] || ""); text = plain(own);
  }
  const date = html.match(/\b20\d\d-\d\d-\d\d(?=T)/)?.[0] || (d => Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10))(new Date((title.match(/[A-Z][a-z]+ \d{1,2}, 20\d\d/)?.[0] || "") + " UTC"));
  return { game: { valorant: "Valorant", overwatch: "Overwatch" }[game] || "League of Legends", title: title || game + " patch notes", date, text, url };
}

/**
 * What Fortnite shows on its own news screen, from an open API for it. Epic's site, where the patch
 * notes are, doesn't let programs read it.
 */
async function fortnite(sig: AbortSignal): Promise<PatchNotes | null> {
  const { data } = JSON.parse(await get("https://fortnite-api.com/v2/news/br", sig, { "User-Agent": "AsaBot/1.0", Accept: "application/json" })) as { data?: { date?: string; motds?: { title?: string; body?: string; hidden?: boolean }[] | null } };
  const text = (data?.motds || []).filter(m => !m.hidden && m.title && m.body).map(m => plain(`${m.title}: ${m.body}`)).join("\n");
  return text ? { game: "Fortnite", title: "the news in the game", date: (data!.date || "").slice(0, 10), text, news: true } : null;
}
/** From the notes Mojang's own launcher shows. Real releases only, not the weekly test versions. */
async function minecraft(sig: AbortSignal): Promise<PatchNotes | null> {
  const base = "https://launchercontent.mojang.com/v2/";
  const { entries = [] } = JSON.parse(await get(base + "javaPatchNotes.json", sig)) as { entries?: { title: string; type: string; date: string; contentPath: string }[] };
  const two = entries.filter(e => e.type === "release").sort((a, b) => b.date.localeCompare(a.date)).slice(0, 2);
  const [first, second] = await Promise.all(two.map(async e => ({ title: e.title, date: e.date.slice(0, 10), text: steamText((JSON.parse(await get(base + e.contentPath, sig)) as { body?: string }).body || "") })));
  if (!first?.text) return null;
  const url = "https://www.minecraft.net/en-us/article/" + first.title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  if (first.text.length < 400 && second) return { game: "Minecraft", tiny: true, url, title: `${first.title}, and before it ${second.title} (${second.date})`, date: first.date, text: first.text + "\n" + second.title + ":\n" + second.text };
  return { game: "Minecraft", ...first, url };
}
/** The newest patch of the first of these that is a game with notes she can read. */
async function lookUp(guesses: string[], sig: AbortSignal): Promise<PatchNotes | null> {
  if (guesses.some(g => /^fortnite\b/.test(g))) return fortnite(sig);
  if (guesses.some(g => /^minecraft(?:\s+java(?:\s+edition)?)?$/.test(g))) return minecraft(sig);
  const page = guesses.find(g => PAGES[g]);
  if (page) return fromPage(page, sig);
  const apps = await Promise.all(guesses.map(async g => {
    const store = JSON.parse(await get("https://store.steampowered.com/api/storesearch/?l=english&cc=US&term=" + encodeURIComponent(g), sig));
    return pickSteamApp(store, g);
  }).map(p => p.catch((err: Error) => err)));
  const app = apps.find(a => a && !(a instanceof Error)) as { id: number; name: string } | undefined;
  if (!app) {
    // Steam not answering isn't the same as no such game.
    const failed = apps.find(a => a instanceof Error);
    if (failed) throw failed;
    return null;
  }
  const news = JSON.parse(await get(`https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?appid=${app.id}&count=8&maxlength=0&format=json&feeds=steam_community_announcements`, sig));
  const notes = newestPatch(app.name, news.appnews?.newsitems || []);
  return notes?.url ? { ...notes, url: `https://store.steampowered.com/news/app/${app.id}/view/${notes.url}` } : notes;
}
/** The newest patch of a game someone named outright, read fresh. Throws when it can't be reached. */
export async function latestPatch(game: string, signal: AbortSignal = AbortSignal.timeout(15_000)): Promise<PatchNotes | null> {
  const typed = game.trim().toLowerCase();
  if (/^fortnite\b/.test(typed)) return null; // its news changes every few days without a patch
  return lookUp([...new Set([...gameGuesses(NICKNAMES.some(([re]) => re.test(typed)) ? typed : ""), typed])], signal);
}

const cache = new Map<string, { at: number; notes: PatchNotes | null }>();
/** The newest patch of the game a question names, or null. `before` is a line from earlier that names it. */
export async function patchNotes(said: string, before: string | null = null, signal?: AbortSignal): Promise<PatchNotes | null> {
  if (process.env.WEB_SEARCH === "false") return null;
  const limit = AbortSignal.timeout(6000), sig = signal ? AbortSignal.any([signal, limit]) : limit;
  const guesses = [...gameGuesses(said), ...(before ? gameGuesses(before) : [])].slice(0, 4);
  const key = guesses.join("|"), known = cache.get(key);
  if (!guesses.length) return null;
  if (known && Date.now() - known.at < 30 * 60_000) return known.notes;
  try {
    // One hiccup gets a second try while there's time.
    const notes = await lookUp(guesses, sig).catch(err => { if (sig.aborted) throw err; return lookUp(guesses, sig); });
    if (cache.size > 50) cache.clear();
    cache.set(key, { at: Date.now(), notes });
    return notes;
  } catch (err) {
    console.warn("Couldn't read patch notes:", (err as Error).message);
    return null;
  }
}

export function patchPrompt(notes: PatchNotes, said: string, now = new Date()): string {
  const part = relevantPart(notes, said);
  return `\nYou read ${notes.news ? "what's new on the news screen in" : "the official patch notes for"} ${notes.game}. Today is ${now.toISOString().slice(0, 10)}; they're from ${notes.date || "recently"}: ${notes.title}\n"""\n${part.text}\n"""\n` +
    "Talk about it like you'd text a friend who hasn't read them: one casual sentence about the one or two changes that matter most, and what you think of them. " +
    "Get them right: spell the names as they are here, and don't turn a buff into a nerf. No lists, no labels, no exact numbers unless they ask. Never mention a change that isn't in the notes." + (notes.news ? " It's news, so it doesn't say what got buffed or nerfed; if they ask that, say you only see the news." : "") + (part.missing.length ? ` They don't mention ${part.missing.join(" or ")}.` : "");
}

const at = (lines: string[], random: number) => lines[Math.min(lines.length - 1, Math.floor(random * lines.length))]!;
/** Answers that don't need the model: they asked about something the notes don't have, or there are no notes. */
export function patchCanned(notes: PatchNotes | null, said: string, random = Math.random()): string | null {
  if (!notes) return surelyPatch(said) ? at(["couldnt find the patch notes for that", "cant find the notes for that one", "idk i cant find the patch notes"], random) : null;
  const part = relevantPart(notes, said);
  if (part.named.length || !part.missing.length || !/\b(?:nerf|buff|chang|rework|touch)\w*/i.test(said)) return null;
  const what = part.missing.join(" ");
  if (notes.news) return at([`idk about ${what}, i only see the news in the game not the patch notes`, `cant see ${notes.game.toLowerCase()} patch notes, just the news. nothing on ${what} there`], random);
  return at([`didnt see ${what} in the last patch notes`, `nah nothing on ${what} in the latest patch`, `latest notes dont mention ${what}`], random);
}

/** Game words that are claims: said without being in the notes, she's mixing something up. */
const CLAIMS = /\b(?:ult(?:imate)?s?|passives?|headshots?|crits?|stuns?|reload\w*|cooldowns?|shields?|armou?r|ammo|recoil|magazines?|melee|heal(?:s|ing|th)?|mana|spawns?|respawns?|servers?|ranked|skins?|maps?|at\s+night|season|y\s*=)\b/gi;
const stem = (w: string) => w.toLowerCase().replace(/^ultimates?$/, "ult").replace(/^armour$/, "armor").replace(/\s+/g, " ").replace(/(?:ing|ed|s)$/, "");
/**
 * What in a line isn't in the notes she was shown: a number, a game word, or a name bent out of
 * shape ("celestials" for the item Celestial Blessing). Opinions are hers and pass.
 */
export function offNotes(line: string, shown: string, said = ""): string[] {
  const text = (shown + "\n" + said).replace(/[’]/g, "'"), low = text.toLowerCase(), off: string[] = [];
  const numbers = new Set(low.match(/\d+(?:\.\d+)?/g) || []), have = new Set((low.match(/[\p{L}\p{N}]+/gu) || []).map(stem));
  const mine = line.replace(/[’]/g, "'");
  for (const n of mine.match(/(?<![\p{L}\d.])\d+(?:\.\d+)?/gu) || []) if (!numbers.has(n)) off.push(n);
  for (const [w] of mine.matchAll(CLAIMS)) if (!have.has(stem(w)) && !low.includes(w.toLowerCase())) off.push(w);
  // Names are the words the notes always write with a capital.
  for (const w of mine.toLowerCase().match(/\p{L}{5,}s\b/gu) || []) {
    const one = w.slice(0, -1);
    if (!new RegExp("\\b" + w + "\\b").test(low) && new RegExp("\\b" + one[0]!.toUpperCase() + one.slice(1) + " [A-Z]").test(text) && !new RegExp("\\b" + one + "\\b").test(text)) off.push(w);
  }
  return off;
}
/** Her answer without the sentences that say something the notes don't. Empty when nothing's left. */
export function keepToNotes(reply: string, notes: PatchNotes, said: string): string {
  const shown = relevantPart(notes, said).text + "\n" + notes.title + " " + notes.date;
  if (!offNotes(reply, shown, said).length) return reply;
  const parts = reply.split(/(?<=[.!?])\s+|\s*(?:—|;|,(?=\s*(?:also|and\s+(?:also|now)|which|so|but|because|since)\b))\s*/i).filter(p => p?.trim());
  const good = parts.filter(p => !offNotes(p, shown, said).length);
  // The first part names the change; what comes after only makes sense with it.
  if (!good.length || good[0] !== parts[0]) return "";
  return good.join(", ").replace(/([.!?]),/g, "$1").replace(/[\s,;—-]+$/, "").trim();
}
/** When every try mixes something up: one change, in the notes' own words. */
export function plainChange(notes: PatchNotes, said: string): string {
  const lines = relevantPart(notes, said).text.split("\n").map(l => l.replace(/^[-•*\s]+/, "").trim());
  const line = lines.find(l => l.length > 25 && l.length < 160 && /\b(?:increased|reduced|decreased|fixed|added|removed|now|no longer)\b/i.test(l)) || lines.find(l => l.length > 25);
  return line ? line.slice(0, 200).replace(/\.$/, "").toLowerCase() : "";
}
