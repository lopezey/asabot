/** Reads times the way people type them: "at 8", "in 20 min", "tmrw at 5", "friday night", "march 3". */

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTH = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const DAY = "sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday|s)?|thu(?:rs?(?:day)?)?|fri(?:day)?|sat(?:urday)?";
const NUMBERS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, "forty-five": 45, "a couple": 2, "a couple of": 2, "a few": 3, "half a": .5, "half an": .5 };
const HOURS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const DATE = `(?:(${MONTH})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?|(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTH})|(\\d{1,2})\\/(\\d{1,2})(?:\\/\\d{2,4})?)(?![\\d:])`;

/** "march 3", "3rd of march", "3/14", and "14/3" when it can't be a month. */
export function parseDate(text: string): { month: number; day: number; found: string } | null {
  const m = text.match(new RegExp("\\b" + DATE, "i"));
  if (!m) return null;
  let month: number, day: number;
  if (m[5]) { month = Number(m[5]); day = Number(m[6]); if (month > 12) [month, day] = [day, month]; }
  else { month = MONTHS.findIndex(x => x.startsWith((m[1] || m[4])!.toLowerCase().slice(0, 3))) + 1; day = Number(m[2] || m[3]); }
  if (month < 1 || month > 12 || day < 1 || day > new Date(2024, month, 0).getDate()) return null;
  return { month, day, found: m[0] };
}

export const dateName = (month: number, day: number) => `${MONTHS[month - 1]} ${day}`;

/** `after`: counted from now ("in 20 min"), so no clock or time zone is involved. */
export interface When { at: Date; rest: string; after?: boolean }
const MIN = 60_000, HOUR = 60 * MIN;

/** The time in a message and the message without it. "past" when they named one that's gone. */
export function parseWhen(text: string, now = new Date()): When | "past" | null {
  // Speech recognition spells them out: "at eight thirty".
  let rest = text.replace(/\b(at|by|around)\s+(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?:\s+(fifteen|thirty|forty[ -]five))?\b(?!\s+(?:of|people|times))/gi, (_, at: string, h: string, m?: string) =>
    `${at} ${HOURS.indexOf(h.toLowerCase()) + 1}${m ? ":" + (/^fi/i.test(m) ? 15 : /^t/i.test(m) ? 30 : 45) : ""}`);
  const take = (re: RegExp, ok: (m: RegExpMatchArray) => boolean = () => true) => { const m = rest.match(re); if (m && !ok(m)) return null; if (m) rest = (rest.slice(0, m.index) + " " + rest.slice(m.index! + m[0].length)); return m; };
  const done = (at: Date): When | "past" => at.getTime() <= now.getTime() ? "past" : { at, rest: rest.replace(/\s+/g, " ").trim() };

  const amount = Object.keys(NUMBERS).sort((a, b) => b.length - a.length).join("|");
  const rel = take(new RegExp(`\\bin\\s+(?:like\\s+|about\\s+|exactly\\s+)?(\\d+(?:\\.\\d+)?|${amount})\\s*(s|secs?|seconds?|m|mins?|minutes?|h|hrs?|hours?|d|days?|w|wks?|weeks?|months?)(?:(\\s+and\\s+a\\s+half)|\\s*(?:and\\s+)?(\\d{1,2})\\s*(?:m|mins?|minutes?)?)?\\b`, "i"));
  if (rel) {
    const fromNow = (at: Date) => { const w = done(at); return w === "past" ? w : { ...w, after: true }; };
    const n = NUMBERS[rel[1]!.toLowerCase()] ?? Number(rel[1]), unit = rel[2]!.toLowerCase();
    if (/^mo/.test(unit)) { const at = new Date(now); at.setMonth(at.getMonth() + Math.round(n)); return fromNow(at); }
    const ms = unit[0] === "s" ? 1000 : unit[0] === "m" ? MIN : unit[0] === "h" ? HOUR : unit[0] === "d" ? 24 * HOUR : 7 * 24 * HOUR;
    // Days are counted on the calendar, so "in 2 days" keeps the hour when the clocks change.
    if (ms >= 24 * HOUR && Number.isInteger(n)) { const at = new Date(now); at.setDate(at.getDate() + n * ms / (24 * HOUR)); return fromNow(at); }
    return fromNow(new Date(now.getTime() + (n + (rel[3] ? .5 : 0)) * ms + (rel[4] && ms === HOUR ? Number(rel[4]) * MIN : 0)));
  }

  // The day.
  let day: Date | null = null, today = false, night = false;
  const plus = (n: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n);
  const date = parseDate(rest);
  if (date) {
    take(new RegExp("\\b(?:on\\s+)?(?:the\\s+)?" + DATE, "i"));
    day = new Date(now.getFullYear(), date.month - 1, date.day);
    if (day < plus(0)) day = new Date(now.getFullYear() + 1, date.month - 1, date.day);
  } else {
    const word = take(/\b(?:(day\s+after\s+tomorrow)|(tomorrow|tomorow|tommorow|tommorrow|tmrw?|tmw|2morrow)|(tonight|tonite|2nite)|(today))\b/i);
    const week = word ? null : take(new RegExp(`\\b(?:on\\s+)?(next\\s+|this\\s+|coming\\s+)?(${DAY})\\b`, "i"), m => !/^(?:sat|sun|wed|mon)$/i.test(m[0]) || /^\s*(?:$|at\b|night|morning|afternoon|evening|\d|[.?!,])/i.test(rest.slice(m.index! + m[0].length)));
    if (word?.[1]) day = plus(2);
    else if (word?.[2]) day = plus(1);
    else if (word) { day = plus(0); today = true; night = !!word[3]; }
    else if (week) {
      const target = DAYS.findIndex(d => d.startsWith(week[2]!.toLowerCase().slice(0, 3)));
      let ahead = (target - now.getDay() + 7) % 7;
      // "next friday" said on a monday is the one after this week's.
      if (/next/i.test(week[1] || "") && ahead + (now.getDay() + 6) % 7 < 7) ahead += 7;
      day = plus(ahead);
      if (ahead === 0) today = true;
    }
  }

  // The time of day.
  const part = take(/\b(?:(?:in\s+the|this|at)\s+)?(morning|afternoon|evening|night)\b/i)?.[1]?.toLowerCase() || (night ? "night" : "");
  const named = take(/\b(?:at\s+|by\s+)?(noon|midday|midnight)\b/i)?.[1]?.toLowerCase();
  const clock = named ? null : take(/(?:\b(?:at|by|around|@)\s*|@\s*)(?:like\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?m\.?|p\.?m\.?|a|p)?(?![\p{L}\d:%$])(?!\s*(?:people|times|percent))/iu) || take(/\b(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?m\.?|p\.?m\.?)(?![\p{L}\d])/iu) || take(/\b(\d{1,2}):(\d{2})\b()/);
  const on = (d: Date, h: number, m = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m);

  if (named) {
    const h = named === "midnight" ? 24 : 12;
    const at = on(day || plus(0), h);
    return done(!day && at <= now ? on(plus(1), h) : at);
  }
  if (clock) {
    const h = Number(clock[1]), min = Number(clock[2] || 0), half = clock[3]?.[0]?.toLowerCase() || "";
    if (h > 24 || min > 59 || (half && (h > 12 || h < 1))) return null;
    if (half || h > 12 || h === 0 || (clock[1]!.length === 2 && clock[1]![0] === "0")) {
      const hour = half ? h % 12 + (half === "p" ? 12 : 0) : h;
      let at = on(day || plus(0), hour, min);
      // "tonight at 1am" is after midnight.
      if (night && hour < 5) at = on(plus(1), hour, min);
      return done(!day && at <= now ? on(plus(1), hour, min) : at);
    }
    const am = h % 12, pm = am + 12;
    if (part === "morning") { const at = on(day || plus(0), am, min); return done(!day && at <= now ? on(plus(1), am, min) : at); }
    if (part) {
      if (part === "night" && (h === 12 || h < 5)) return done(on(new Date((day || plus(0)).getTime() + 26 * HOUR), am, min));
      const at = on(day || plus(0), pm, min);
      return done(!day && at <= now ? on(plus(1), pm, min) : at);
    }
    // No am or pm: the next time the clock says it; on another day, the hour people are up.
    if (!day || today) {
      // "at 3" in the afternoon isn't 3 in the morning, unless they're up that late already.
      const late = now.getHours() >= 21 || now.getHours() < 6;
      const next = [on(plus(0), am, min), on(plus(0), pm, min), ...(day ? [] : [on(plus(1), am, min), on(plus(1), pm, min)])].find(t => t > now && (late || t.getHours() >= 6));
      return next ? done(next) : (/* today, but it's gone */ "past");
    }
    return done(on(day, h >= 8 && h < 12 ? am : pm === 24 ? 12 : pm, min));
  }
  const usual: Record<string, number> = { morning: 9, afternoon: 15, evening: 19, night: 21 };
  if (part) {
    const at = on(day || plus(0), usual[part]!);
    if (at > now) return done(at);
    if (night) return done(new Date(now.getTime() + HOUR));
    return day ? "past" : done(on(plus(1), usual[part]!));
  }
  // "today" alone isn't a time yet.
  return day && !today ? done(on(day, 10)) : null;
}
