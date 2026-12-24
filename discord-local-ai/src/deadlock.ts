/**
 * Deadlock tips from deadlock-api.com, a free service made for other programs: what people build on a
 * hero and how often it wins, and which heroes beat which. The game's wiki doesn't let programs read it.
 * Only its light, shared answers are used, and they're kept for hours, so it's hardly ever asked.
 */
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
    const value = read(await r.json() as Raw[]);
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

const AGAINST = /\b(?:counters?|against|beats?|vs|versus|stop|kill|deal\s+with|handle|fight|dying\s+to|losing\s+to|survive)\b/i;
const best = (picks: Pick[], items: Map<number, Item>, used: Set<string>) => picks.filter(p => p.pick_pct >= 15 && items.has(p.item_id) && !used.has(items.get(p.item_id)!.name))
  .sort((a, b) => b.winrate_pct + b.pick_pct / 10 - a.winrate_pct - a.pick_pct / 10).slice(0, 3).map(p => { const n = items.get(p.item_id)!.name; used.add(n); return n; });

/** What to tell her about the hero or item they asked about, or "" when it's neither. */
export function deadlockFacts(said: string, heroes: Hero[], items: Item[], matchups: Matchup[]): string {
  const hero = named(heroes, said), byId = new Map(items.map(i => [i.id, i]));
  if (!hero) {
    const item = named(items.filter(i => i.does), said);
    if (!item) return "";
    // Named, or her model makes up who it's good on.
    const buyers = heroes.map(h => ({ name: h.name, pct: Math.max(0, ...[...h.popular.early, ...h.popular.mid, ...h.popular.late].filter(p => p.item_id === item.id).map(p => p.pick_pct)) }))
      .filter(h => h.pct >= 10).sort((a, b) => b.pct - a.pct).slice(0, 3).map(h => h.name);
    return `- ${item.name}, a ${item.slot} item for ${item.cost} souls: ${item.does}` + `\n- Bought most by: ${buyers.join(", ") || "no hero in particular, any of them can use it"}`;
  }
  const facts = [`- ${hero.name}: ${hero.role}. ${hero.playstyle}`], used = new Set<string>();
  if (AGAINST.test(said)) {
    const winning = matchups.filter(m => m.enemy_hero_id === hero.id && m.hero_id !== hero.id && m.matches_played >= 2000)
      .map(m => ({ name: heroes.find(h => h.id === m.hero_id)?.name, rate: 100 * m.wins / m.matches_played })).filter(m => m.name).sort((a, b) => b.rate - a.rate).slice(0, 4);
    if (winning.length) facts.push(`- Heroes that do best against ${hero.name} this month: ${winning.map(m => `${m.name} (wins ${m.rate.toFixed(0)}%)`).join(", ")}`);
    const slots = [...hero.popular.early, ...hero.popular.mid, ...hero.popular.late].filter(p => p.pick_pct >= 25).map(p => byId.get(p.item_id)?.slot);
    const gun = slots.filter(s => s === "weapon").length >= slots.filter(s => s === "spirit").length;
    // The ones people really buy, off every hero's list.
    const bought = new Map<number, number>();
    for (const h of heroes) for (const p of [...h.popular.early, ...h.popular.mid, ...h.popular.late]) bought.set(p.item_id, (bought.get(p.item_id) || 0) + p.pick_pct);
    const stops = items.filter(i => i.slot === "vitality" && (gun ? i.stops.bullet : i.stops.spirit)).filter(i => bought.has(i.id)).sort((a, b) => bought.get(b.id)! - bought.get(a.id)!).slice(0, 4).map(i => i.name);
    facts.push(`- Most ${hero.name} players build ${gun ? "gun damage" : "spirit damage"}` + (stops.length ? `, so items that block it help: ${stops.join(", ")}` : ""));
  } else {
    const line = (when: string, picks: Pick[]) => { const names = best(picks, byId, used); return names.length ? `- ${when}: ${names.join(", ")}` : ""; };
    facts.push(...[line("Items that win most early", hero.popular.early), line("Mid game", hero.popular.mid), line("Late game", hero.popular.late)].filter(Boolean));
  }
  return facts.join("\n");
}

export async function deadlockTips(said: string, signal: AbortSignal): Promise<string> {
  const [heroes, items] = await Promise.all([
    get("/v1/assets/heroes?only_active=true", r => r.map(readHero), signal),
    get("/v1/assets/items/by-type/upgrade", r => r.filter(i => i.shopable !== false).map(readItem), signal)
  ]);
  const needs = AGAINST.test(said) && named(heroes, said);
  const matchups = needs ? await get("/v1/analytics/hero-counter-stats", r => r.map(m => ({ hero_id: m.hero_id, enemy_hero_id: m.enemy_hero_id, wins: m.wins, matches_played: m.matches_played })), signal).catch(() => []) : [];
  return deadlockFacts(said, heroes, items, matchups);
}
