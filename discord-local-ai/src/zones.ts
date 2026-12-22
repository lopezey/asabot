/** Time zones as people say them, and clock times in one. */

const SAID: [RegExp, string][] = [
  [/^(?:e[sd]?t|eastern|new york|nyc|florida|miami|boston|atlanta|toronto)$/, "America/New_York"], [/^(?:c[sd]?t|central|chicago|texas|houston|dallas|austin)$/, "America/Chicago"],
  [/^(?:m[sd]?t|mountain|denver|colorado|utah)$/, "America/Denver"], [/^(?:arizona|phoenix)$/, "America/Phoenix"], [/^(?:p[sd]?t|pacific|california|cali|la|los angeles|seattle|vegas|las vegas)$/, "America/Los_Angeles"],
  [/^(?:ak[sd]t|alaska)$/, "America/Anchorage"], [/^(?:hst|hawaii)$/, "Pacific/Honolulu"], [/^(?:gmt|utc|zulu)$/, "UTC"], [/^(?:bst|uk|british|england|london)$/, "Europe/London"],
  [/^(?:ces?t|central european|germany|france|spain|italy)$/, "Europe/Paris"], [/^(?:ees?t|greece)$/, "Europe/Athens"], [/^(?:jst|japan)$/, "Asia/Tokyo"], [/^(?:kst|korea)$/, "Asia/Seoul"],
  [/^(?:ist|india)$/, "Asia/Kolkata"], [/^(?:aes?t|aedt|sydney)$/, "Australia/Sydney"], [/^(?:mexico|mexico city|cdmx)$/, "America/Mexico_City"], [/^(?:brt|brazil)$/, "America/Sao_Paulo"], [/^(?:philippines|pht)$/, "Asia/Manila"]
];
let cities: Map<string, string> | undefined;

/** "pst", "pacific time", "london", "Europe/Madrid" -> a zone, or null. */
export function zoneOf(said: string): string | null {
  const t = said.toLowerCase().replace(/\b(?:standard|daylight|time\s*zone|time|the)\b/g, " ").replace(/[^\p{L}/_ ]/gu, "").replace(/\s+/g, " ").trim();
  if (!t) return null;
  const known = SAID.find(([re]) => re.test(t))?.[1];
  if (known) return known;
  cities ??= new Map(Intl.supportedValuesOf("timeZone").flatMap(z => [[z.toLowerCase(), z], [z.split("/").at(-1)!.toLowerCase().replace(/_/g, " "), z]] as [string, string][]));
  return cities.get(t) || cities.get(t.replace(/ /g, "_")) || null;
}

const parts = new Map<string, Intl.DateTimeFormat>();
/** What the clock there says at this moment, as a Date whose own hours and minutes are that clock's. */
export function toWall(at: Date, zone?: string): Date {
  if (!zone) return at;
  let f = parts.get(zone);
  if (!f) parts.set(zone, f = new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" }));
  const p = Object.fromEntries(f.formatToParts(at).map(x => [x.type, Number(x.value)]));
  return new Date(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!);
}
/** The moment when the clock there says this. */
export function fromWall(wall: Date, zone?: string): Date {
  if (!zone) return wall;
  const want = Date.UTC(wall.getFullYear(), wall.getMonth(), wall.getDate(), wall.getHours(), wall.getMinutes(), wall.getSeconds());
  let at = want;
  // Twice, for a time close to when the clocks change.
  for (let i = 0; i < 2; i++) {
    const w = toWall(new Date(at), zone);
    at += want - Date.UTC(w.getFullYear(), w.getMonth(), w.getDate(), w.getHours(), w.getMinutes(), w.getSeconds());
  }
  return new Date(at);
}
export const zoneName = (zone: string) => (new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "longGeneric" }).formatToParts(new Date()).find(p => p.type === "timeZoneName")?.value || zone).toLowerCase();
