/**
 * Deadlock tips from deadlock-api.com, a free service made for other programs: what people build on a
 * hero and how often it wins, and which heroes beat which. The game's wiki doesn't let programs read it.
 * Only its light, shared answers are used, and they're kept for hours, so it's hardly ever asked.
 */
import { inTime } from "./net.ts";

const API = "https://api.deadlock-api.com", UA = { "User-Agent": "AsaDiscordBot/1.0 (personal Discord bot)" };
const HOURS = 6 * 3_600_000;
interface Pick { item_id: number; pick_pct: number; winrate_pct: number }
export interface Hero { id: number; name: string; role: string; playstyle: string; popular: Record<"early" | "mid" | "late", Pick[]> }
export interface Item { id: number; name: string; slot: string; cost: number; does: string; stops: { bullet: boolean; spirit: boolean } }
export interface Matchup { hero_id: number; enemy_hero_id: number; wins: number; matches_played: number }

const plain = (t: unknown) => String(t ?? "").replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
type Raw = Record<string, any>;
export const readHero = (h: Raw): Hero => ({ id: h.id, name: h.name, role: plain(h.description?.role), playstyle: plain(h.description?.playstyle),
  popular: { early: h.popular_items?.early_game || [], mid: h.popular_items?.mid_game || [], late: h.popular_items?.late_game || [] } });
export const readItem = (i: Raw): Item => {
  const more = (k: string) => Object.entries((i.properties || {}) as Raw).some(([name, p]) => new RegExp(`^${k}(?:Armor)?Resist$`, "i").test(name) && parseFloat(p?.value) > 0);
  const does = plain(i.description?.desc ?? i.description?.active ?? i.description?.passive);
  return { id: i.id, name: i.name, slot: i.item_slot_type || "", cost: i.cost || 0, does, stops: { bullet: more("Bullet") || /immune to bullets/i.test(does), spirit: more("Tech") || more("Spirit") } };
};

const kept = new Map<string, { at: number; value: unknown }>();
/** Kept for hours; what's kept is still used when the service is down. */
async function get<T>(path: string, read: (raw: Raw[]) => T, signal: AbortSignal): Promise<T> {
  const had = kept.get(path);
  if (had && Date.now() - had.at < HOURS) return had.value as T;
  try {
    const r = await fetch(API + path, { headers: UA, signal });
    if (!r.ok) throw Error("HTTP " + r.status);
    const value = read(await inTime(signal, r.json()) as Raw[]);
    kept.set(path, { at: Date.now(), value });
    return value;
  } catch (err) { if (had) return had.value as T; throw err; }
}

const norm = (t: string) => t.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9 ]/g, "").replace(/\s+/g, " ").trim();
/** How many letters apart two words are. */
function apart(a: string, b: string): number {
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length]!;
}
export function named<T extends { name: string }>(list: T[], said: string): T | undefined {
  const t = ` ${norm(said)} `, words = t.trim().split(" ");
  return [...list].sort((a, b) => b.name.length - a.name.length).find(x => t.includes(` ${norm(x.name)} `) || t.includes(` ${norm(x.name)}s `)) ??
    // "geist", "krill", "talon"
    list.find(x => norm(x.name).split(" ").some(w => w.length > 4 && words.includes(w))) ??
    // Typos, and what speech-to-text makes of them: "vindic2", "infernous".
    list.find(x => { const n = norm(x.name); return n.length > 5 && !n.includes(" ") && words.some(w => Math.abs(w.length - n.length) < 3 && apart(w, n) <= Math.floor(n.length / 4 + 0.25)); });
}

const AGAINST = /\b(?:counters?|countering|against|beats?|vs|versus|stop|kill|deal\s+with|handle|fight|dying\s+to|losing\s+to|survive)\b/i;
const best = (picks: Pick[], items: Map<number, Item>, used: Set<string>) => picks.filter(p => p.pick_pct >= 15 && items.has(p.item_id) && !used.has(items.get(p.item_id)!.name))
  .sort((a, b) => b.winrate_pct + b.pick_pct / 10 - a.winrate_pct - a.pick_pct / 10).slice(0, 3).map(p => { const n = items.get(p.item_id)!.name; used.add(n); return n; });

/** Who it's about: "what should i build on abrams against haze" is abrams (mine) and haze (foe). */
function sides(said: string, heroes: Hero[]): { mine?: Hero; foe?: Hero } {
  const at = said.match(AGAINST);
  if (!at) return { mine: named(heroes, said) };
  const after = said.slice(at.index! + at[0].length), foe = named(heroes, after) ?? named(heroes, said);
  return { foe, mine: foe && named(heroes.filter(h => h !== foe), said) };
}
/**
 * Heroes that do well against this one, or that it does well against. Measured against how they do
 * in general: the month's strongest heroes would be the "counter" to everybody otherwise.
 */
function matched(hero: Hero, heroes: Hero[], matchups: Matchup[], beats = false): string[] {
  const other = (m: Matchup) => beats ? m.enemy_hero_id : m.hero_id, rate = (list: Matchup[]) => list.reduce((n, m) => n + m.wins, 0) / list.reduce((n, m) => n + m.matches_played, 0);
  const all = matchups.filter(m => m.hero_id !== m.enemy_hero_id);
  const found = all.filter(m => (beats ? m.hero_id : m.enemy_hero_id) === hero.id && m.matches_played >= 2000)
    .map(m => ({ name: heroes.find(h => h.id === other(m))?.name, rate: rate([m]), gain: rate([m]) - rate(all.filter(x => other(x) === other(m))) })).filter(m => m.name);
  const winning = found.filter(m => m.rate >= 0.48);
  return (winning.length > 1 ? winning.sort((a, b) => b.gain - a.gain) : found.sort((a, b) => b.rate - a.rate)).slice(0, 4).map(m => m.name!);
}
/** What this hero's players mostly deal, and the items people really buy that block it. */
function blocks(hero: Hero, heroes: Hero[], items: Item[]): { gun: boolean; stops: string[] } {
  const byId = new Map(items.map(i => [i.id, i])), all = (h: Hero) => [...h.popular.early, ...h.popular.mid, ...h.popular.late];
  const slots = all(hero).filter(p => p.pick_pct >= 25).map(p => byId.get(p.item_id)?.slot);
  const gun = slots.filter(s => s === "weapon").length >= slots.filter(s => s === "spirit").length, bought = new Map<number, number>();
  for (const h of heroes) for (const p of all(h)) bought.set(p.item_id, (bought.get(p.item_id) || 0) + p.pick_pct);
  return { gun, stops: items.filter(i => i.slot === "vitality" && (gun ? i.stops.bullet : i.stops.spirit) && bought.has(i.id)).sort((a, b) => bought.get(b.id)! - bought.get(a.id)!).slice(0, 4).map(i => i.name) };
}
function builds(hero: Hero, items: Item[]): { early: string[]; mid: string[]; late: string[] } {
  const byId = new Map(items.map(i => [i.id, i])), used = new Set<string>();
  return { early: best(hero.popular.early, byId, used), mid: best(hero.popular.mid, byId, used), late: best(hero.popular.late, byId, used) };
}

/** Notes about the hero they asked about, for a question the ready lines below don't cover. "" when no hero is named. */
export function deadlockFacts(said: string, heroes: Hero[], items: Item[], matchups: Matchup[]): string {
  const { mine, foe } = sides(said, heroes), hero = mine ?? foe;
  if (!hero) return "";
  const b = builds(hero, items), beatenBy = matched(hero, heroes, matchups);
  return [`- ${hero.name}: ${hero.role}. ${hero.playstyle}`, b.early.length ? `- Items that win most early: ${b.early.join(", ")}` : "", b.mid.length ? `- Mid game: ${b.mid.join(", ")}` : "",
    b.late.length ? `- Late game: ${b.late.join(", ")}` : "", beatenBy.length ? `- Heroes that do best against ${hero.name} this month: ${beatenBy.join(", ")}` : ""].filter(Boolean).join("\n");
}

const BUILD = /\b(?:builds?|buy|items?|loadout|rush|get|run)\b/i;
/** "who does haze counter": the other way around. */
const WHO_IT_BEATS = /\b(?:who|what)\b.{0,12}\b(?:does|do|can|is|are)\b.+\b(?:counters?|beats?|kill|good\s+(?:against|vs))\W*$/i;
/**
 * The answer to the usual questions (builds, counters, what an item does), written here: given the
 * same numbers, her model adds heroes and advice that aren't in them. "" for anything else.
 */
export function deadlockLine(said: string, heroes: Hero[], items: Item[], matchups: Matchup[], random: () => number = Math.random): string {
  const one = <T>(from: T[]) => from[Math.min(from.length - 1, Math.floor(random() * from.length))]!;
  // Two of the best few, so the same question doesn't always get the same words.
  const two = (from: string[]) => { const a = one(from), rest = from.filter(x => x !== a); return rest.length ? [a, one(rest)] : from; };
  const and = (names: string[]) => names.join(" and "), or = (names: string[]) => names.join(" or ");
  const { mine, foe } = sides(said, heroes);
  if (foe && !mine && WHO_IT_BEATS.test(said)) {
    const beats = matched(foe, heroes, matchups, true);
    return beats.length ? one([`${foe.name} does well against ${and(two(beats))} right now`, `${and(two(beats))} lose to ${foe.name} the most this month`]) : "";
  }
  if (mine && BUILD.test(said) || mine && foe) {
    const b = builds(mine, items), block = foe && blocks(foe, heroes, items);
    if (!b.early.length || !b.mid.length) return "";
    const extra = block?.stops.length ? `. ${or(two(block.stops))} for ${foe!.name}'s ${block.gun ? "bullets" : "spirit damage"}` : "";
    const late = b.late.length ? `, ${one(b.late)} late` : "";
    return one([`${and(two(b.early))} early, then ${and(two(b.mid))}${late}`, `start ${and(two(b.early))}, go into ${and(two(b.mid))}${late}`, `on ${mine.name} i'd open ${and(two(b.early))}, then ${and(two(b.mid))}${late}`]) + extra;
  }
  if (foe) {
    const winners = matched(foe, heroes, matchups), { gun, stops } = blocks(foe, heroes, items);
    if (!winners.length && !stops.length) return "";
    const who = winners.length ? or(two(winners)) : "", what = stops.length ? or(two(stops)) : "", damage = gun ? "bullets" : "spirit damage";
    if (!who) return `${what} for the ${damage}`;
    if (!what) return `play ${who}, they do well against ${foe.name} right now`;
    return one([`play ${who}, they do well against ${foe.name} this month. if you're stuck on your hero get ${what} for the ${damage}`, `${who}. or buy ${what}, ${foe.name} is mostly ${damage}`, `${foe.name} is mostly ${damage} so ${what} helps a lot. ${who} if you can swap`]);
  }
  const item = mine ? undefined : named(items.filter(i => i.does), said);
  if (!item) return "";
  const does = (item.does.match(/^.{20,220}?[.!](?=\s|$)/)?.[0] ?? item.does.slice(0, 220)).replace(/[.\s]+$/, "").replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase());
  return one([`${item.name}: ${does}. ${item.cost} souls`, `${does}. it's ${item.cost} souls`, `it's a ${item.cost} soul ${item.slot} item. ${does}`]);
}

/** Ready to say, or notes for her model. Both empty when no hero or item is named. */
export async function deadlockTips(said: string, signal: AbortSignal): Promise<{ ready: string; facts: string }> {
  const [heroes, items] = await Promise.all([
    get("/v1/assets/heroes?only_active=true", r => r.map(readHero), signal),
    get("/v1/assets/items/by-type/upgrade", r => r.filter(i => i.shopable !== false).map(readItem), signal)
  ]);
  const needs = AGAINST.test(said) && named(heroes, said);
  const matchups = needs ? await get("/v1/analytics/hero-counter-stats", r => r.map(m => ({ hero_id: m.hero_id, enemy_hero_id: m.enemy_hero_id, wins: m.wins, matches_played: m.matches_played })), signal).catch(() => []) : [];
  const ready = deadlockLine(said, heroes, items, matchups);
  return { ready, facts: ready ? "" : deadlockFacts(said, heroes, items, matchups) };
}
