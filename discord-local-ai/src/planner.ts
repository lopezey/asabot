/**
 * Reminders and birthdays. Both are plain code: what she's told to remember has to be exact, and
 * it has to come back at the right minute whether or not the model is busy.
 */
import { inData, loadJson, saveJson } from "./datafile.ts";
import { dateName, parseDate, parseWhen } from "./when.ts";
import { hasSlur, insteadOfSlur } from "./slurs.ts";
import { fromWall, toWall, zoneName, zoneOf } from "./zones.ts";

/** Where a reminder was asked for, which is where it comes back. */
export type Place = { kind: "server"; channelId: string } | { kind: "dm" } | { kind: "telegram"; chatId: number };
export interface Reminder { id: number; userId: string; place: Place; at: number; made: number; what: string; lead: "to" | "that"; forAll?: boolean; tries?: number; every?: Every; zone?: string; after?: boolean }
export type Every = "day" | "weekday" | "week" | "month";
export interface Birthday { month: number; day: number; channelId: string; posted?: number }
interface Saved { nextId: number; reminders: Reminder[]; birthdays: Record<string, Birthday>; birthdayChannel?: string; zones: Record<string, string> }

export interface Asker {
  userId: string;
  place: Place;
  now: Date;
  /** How a time is written here: Discord shows each person their own time zone. */
  time: (at: Date, now: Date, zone?: string) => string;
  /** Members by id, for "when's kev's birthday". Empty outside the server. */
  names?: Map<string, string>;
}

const MAX_EACH = 25, YEAR = 366 * 86_400_000, LATE = 5 * 60_000;
const used = new Map<string, string[]>();
/** One of these, going through all of them before any comes back. */
function pick(lines: string[], random = Math.random()): string {
  const key = lines.join("|"), done = used.get(key) || [];
  const left = lines.filter(l => !done.includes(l)), from = left.length ? left : lines.filter(l => l !== done.at(-1));
  const line = from[Math.min(from.length - 1, Math.floor(random * from.length))]!;
  if (used.size > 200) used.clear();
  used.set(key, left.length ? [...done, line] : [line]);
  return line;
}

/** "8:30 PM", "tomorrow 8:30 PM", "Fri, Dec 25, 8:30 PM". For Telegram and calls. */
export function plainTime(at: Date, now: Date, zone?: string): string {
  at = toWall(at, zone); now = toWall(now, zone);
  const clock = at.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).replace(":00", "").toLowerCase();
  const days = Math.round((new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86_400_000);
  return days === 0 ? clock : days === 1 ? "tomorrow at " + clock : at.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).toLowerCase() + " at " + clock;
}
export function discordTime(at: Date, now: Date): string {
  return `<t:${Math.floor(at.getTime() / 1000)}:${at.toDateString() === now.toDateString() ? "t" : "f"}>`;
}

/** "call my mom" -> "call your mom": she says it back to them. */
export function toYou(text: string): string {
  const swap: Record<string, string> = { my: "your", mine: "yours", myself: "yourself", me: "you", i: "you", im: "you're", "i'm": "you're", ive: "you've", "i've": "you've", "i'll": "you'll", "i'd": "you'd", am: "are" };
  // "8 am" and "a.m." aren't "are".
  return text.replace(/(\d\s*)?(?<![\p{L}'])(i'm|i've|i'll|i'd|myself|mine|my|me|ive|im|am|i)(?![\p{L}'])/giu, (all, digits: string | undefined, w: string) => digits ? all : swap[w.toLowerCase()]!);
}

/** Other ways to ask for one. They only count with a time in them. */
const NUDGE = "(?:ping|poke|wake|dm|text|message|hit|nudge|alert|notify)\\s+me(?:\\s+up)?|tell\\s+me(?=\\s+to\\b)";
export type Ask = { what: string; lead: "to" | "that"; forAll: boolean; at: Date | "past" | null; every?: Every; zone?: string; after?: boolean };
const WEEKDAY = "(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?";
/** Takes "every" out: "every monday at 9" is monday at 9, and then every week. "often" is more than once a day. */
function repeats(text: string): { text: string; every?: Every | "often" } {
  let every: Every | "often" | undefined;
  const to = (kind: Every | "often", keep: string) => { every = kind; return keep; };
  const out = text
    .replace(/\bevery\s*(?:single\s+)?(?:other\s+\w+|(?:\d+|two|three|few|couple(?:\s+of)?)\s+\w+|hour|minute|min|second|sec)\b|\bhourly\b/i, () => to("often", " "))
    .replace(/\bevery\s*(?:single\s+)?(morning|afternoon|evening|night)\b|\bnightly\b/i, (_, part: string) => to("day", "at " + (part || "night")))
    .replace(/\b(?:every\s*(?:single\s+)?|on\s+)weekdays?\b/i, () => to("weekday", " "))
    .replace(/\bevery\s*(?:single\s+)?day\b|\b(?:daily|everyday)\b/i, () => to("day", " "))
    .replace(new RegExp(`\\bevery\\s*(?:single\\s+)?(${WEEKDAY})s?\\b`, "i"), (_, day: string) => to("week", "on " + day))
    .replace(/\bevery\s+week\b|\bweekly\b/i, () => to("week", " "))
    .replace(/\bevery\s+month\b|\bmonthly\b/i, () => to("month", " "));
  return { text: out.replace(/\s+/g, " ").trim(), ...(every ? { every } : {}) };
}
/** "at 8pm est": just this one is in that zone. "est" has to come right after a time, so "la" and "et" don't count elsewhere. */
function zoneSaid(text: string): { text: string; zone?: string } {
  const m = text.match(/(\b\d{1,2}(?::\d\d)?\s*(?:[ap]\.?m\.?)?|\bnoon|\bmidnight)\s*(?:in\s+)?(\(?(?:[ecmp][sd]?t|gmt|utc|bst|ces?t|jst|kst|aes?t|aedt|ak[sd]t|hst|(?:eastern|central|mountain|pacific)(?:\s+time)?|uk\s+time)\)?)(?![\p{L}\d])/iu);
  const zone = m && zoneOf(m[2]!);
  return zone ? { text: text.replace(m![0], m![1]!), zone } : { text };
}
/** The next time after `now`, at the same hour on the clock. */
export function nextTime(at: Date, every: Every, now: Date): Date {
  for (let n = 1; ; n++) {
    let next = new Date(at);
    if (every === "month") {
      next = new Date(at.getFullYear(), at.getMonth() + n, 1, at.getHours(), at.getMinutes(), at.getSeconds());
      next.setDate(Math.min(at.getDate(), new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()));
    } else next.setDate(at.getDate() + n * (every === "week" ? 7 : 1));
    if (next > now && !(every === "weekday" && (next.getDay() + 6) % 7 > 4)) return next;
  }
}
/** "someone" is a reminder meant for another person, which she doesn't do. */
/** "asa remind me at 8 to queue", or null when it isn't one ("you remind me of my ex"). */
export function parseReminder(said: string, botName: string, instant = new Date(), home?: string): Ask | "repeating" | "someone" | null {
  const local = zoneSaid(said), zone = local.zone || home, now = toWall(instant, zone), again = repeats(local.text.replace(/[’]/g, "'").replace(/\s+/g, " ").trim()), text = again.text;
  if (!/\bremind|\blet me forget\b/i.test(text) && !new RegExp("\\b(?:" + NUDGE + ")\\b", "i").test(text)) return null;
  const own = botName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const when = parseWhen(text, now);
  const lead_in = `^(?:(?:hey|yo|ok|okay|bro|and|also|please|pls|plz|${own}|@${own}|can|could|will|would|u|you|i need you to|i want you to)[\\s,.!]+)*`;
  const start = new RegExp(`${lead_in}(?:remind\\s+(me|us|everyone|everybody|the\\s+(?:server|chat|boys|guys|squad))\\b|(?:set|make|create)\\s+(?:me\\s+|us\\s+)?(?:up\\s+)?an?\\s+reminder\\b|a?\\s*reminder\\b(?=.*\\d)|(?:don'?t|dont)\\s+let\\s+(me)\\s+forget\\b${when ? "|(?:" + NUDGE + ")\\b" : ""})[\\s,:]*`, "i");
  const body = when && when !== "past" ? when.rest : when === "past" ? text.replace(/\b(?:at|today|tonight)\b\s*[\d:]*\s*(?:am|pm)?/gi, " ").replace(/\s+/g, " ").trim() : text;
  const m = body.match(start);
  if (!m) return when && new RegExp(`${lead_in}remind\\s+(?!me\\b|us\\b|you\\b|u\\b)`, "i").test(body) ? "someone" : null;
  let what = body.slice(m[0].length).trim();
  // "remind me why i play this" is a question, "remind me of my ex" a feeling.
  if (/^(?:of|why|how|what|who|when|where|which|again)\b/i.test(what) && !when) return null;
  if (again.every === "often") return "repeating";
  let at = when;
  if (again.every === "weekday" && when && when !== "past" && (when.at.getDay() + 6) % 7 > 4) at = { ...when, at: nextTime(when.at, "weekday", now) };
  what = what.replace(/^for\s+(?=to\b)/i, ""); // "a reminder for 9pm to log off"
  const lead = /^(?:that|about|abt|of|for|i|im|i'm|my|the|we)\b/i.test(what) ? "that" : "to";
  what = what.replace(/^(?:to|that|about|abt|of|for)\s+/i, "").replace(/[\s,]+(?:please|pls|plz|thanks|thx|ty|at|on|by)?[\s.!?,]*$/i, "").replace(/^[\s,.:]+/, "").slice(0, 200);
  return { what: toYou(what), lead, forAll: !!m[1] && !/^me$/i.test(m[1]), at: at === "past" ? "past" : at ? fromWall(at.at, zone) : null, ...(zone ? { zone } : {}), ...(at && at !== "past" && at.after ? { after: true } : {}), ...(again.every ? { every: again.every } : {}) };
}

export class Planner {
  private saved: Saved;
  /** Asked "when?" and waiting for the answer. */
  private waiting = new Map<string, { ask: Ask; until: number }>();
  readonly file: string;
  readonly botName: string;
  constructor(botName: string, file = inData("planner.json")) {
    this.file = file;
    this.botName = botName;
    this.saved = loadJson<Saved>(file, { nextId: 1, reminders: [], birthdays: {}, zones: {} });
  }
  private save() { saveJson(this.file, this.saved); }
  private key(a: Asker) { return a.userId + "|" + (a.place.kind === "server" ? a.place.channelId : a.place.kind); }

  /** Her answer when a message is about reminders or birthdays, or null when it isn't. */
  answer(said: string, a: Asker): string | null {
    return this.zone(said, a) ?? this.reminder(said, a) ?? this.birthday(said, a);
  }

  /** "8" is an answer to "when" too. */
  private static whenOf(said: string, now: Date) { return parseWhen(/^\D{0,6}\d{1,2}(?::\d\d)?\W*$/.test(said) ? "at " + said.replace(/[^\d:]/g, "") : said, now); }
  /** She asked this person "when" here, and this is the time: it's for her, even without her name. */
  answersWhen(said: string, userId: string, channelId: string, now = new Date()): boolean {
    const waiting = this.waiting.get(userId + "|" + channelId);
    return !!waiting && waiting.until >= now.getTime() && !!Planner.whenOf(zoneSaid(said).text, now);
  }
  /** Cheap check before waiting for the rest of what they're typing. Changes nothing. */
  mightAnswer(said: string, a: Asker): boolean {
    return /\bremind|\blet me forget\b|\btime\s*zone\b|\bi(?:'?m| am) (?:in|on) [\p{L} ]{2,24}\b/iu.test(said) || /\b(?:ping|poke|wake|dm|text|message|hit|nudge|alert|notify|tell)\s+me\b|\b(?:birthday|bday|b-day|born)\b/i.test(said) || this.waiting.has(this.key(a));
  }

  // ---- Time zones ----

  private zone(said: string, a: Asker): string | null {
    if (/\bwhat(?:'?s|\s+is)?\s+my\s+time\s*zone\b/i.test(said)) return this.saved.zones[a.userId] ? zoneName(this.saved.zones[a.userId]!) : "u never told me, so i go by the server's";
    const m = said.match(/\bmy\s+time\s*zone\s*(?:is|'s|:|=|to)?\s+(?:in\s+)?([\p{L}/_ ]{2,30})/iu) || said.match(/\bi(?:'?m|\s+am)\s+(?:in|on)\s+([\p{L}/_ ]{2,24}?)\s+time(?:\s*zone)?\b/iu) || said.match(/\bi(?:'?m|\s+am)\s+(?:in|on)\s+([ecmp][sd]t|gmt|utc|bst|cest|jst|kst|aest|aedt|hst)\b/i);
    if (!m) return null;
    const words = m[1]!.trim().split(/\s+/);
    let zone: string | null = null;
    // "my time zone is pacific btw": the longest start that is one.
    for (let n = Math.min(words.length, 4); n && !zone; n--) zone = zoneOf(words.slice(0, n).join(" "));
    if (!zone) return /\btime\s*zone\b/i.test(said) ? "idk that one, say it like pacific, est or a big city near u" : null;
    const before = this.saved.zones[a.userId];
    this.saved.zones[a.userId] = zone;
    // They're likely saying it because the time she just gave was wrong: "at 8" stays 8, on their clock.
    const fix = before === zone ? [] : this.saved.reminders.filter(r => r.userId === a.userId && !r.after && r.zone === before && a.now.getTime() - r.made < 15 * 60_000);
    for (const r of fix) {
      const moved = fromWall(toWall(new Date(r.at), before), zone).getTime();
      if (moved > a.now.getTime()) { r.at = moved; r.zone = zone; }
    }
    this.save();
    const last = fix.filter(r => r.zone === zone && (a.place.kind !== "server" || r.place.kind === "server")).at(-1);
    return `ok, ${zoneName(zone)}` + (last ? `. so that reminder is ${a.time(new Date(last.at), a.now, zone)} now` : "");
  }

  // ---- Reminders ----

  /** What this person may see here: a reminder from a DM is never mentioned in the server. */
  private mine(a: Asker): Reminder[] {
    return this.saved.reminders.filter(r => r.userId === a.userId && (a.place.kind !== "server" || r.place.kind === "server")).sort((x, y) => x.at - y.at);
  }
  private line(r: Reminder, a: Asker) { return `${r.every ? `every ${r.every}, next ` : ""}${a.time(new Date(r.at), a.now, r.zone)}: ${r.what || "just a ping"}`; }

  private reminder(said: string, a: Asker): string | null {
    const waiting = this.waiting.get(this.key(a));
    if (waiting) {
      if (waiting.until < a.now.getTime() || /\b(?:never\s*mind|nvm|forget it|cancel)\b/i.test(said)) {
        this.waiting.delete(this.key(a));
        if (waiting.until >= a.now.getTime()) return pick(["ok nvm then", "aight forget it"]);
      } else if (!/\bremind/i.test(said)) {
        const local = zoneSaid(said), zone = local.zone || waiting.ask.zone, when = Planner.whenOf(local.text, toWall(a.now, zone));
        if (when) { this.waiting.delete(this.key(a)); return this.keep({ ...waiting.ask, at: when === "past" ? "past" : fromWall(when.at, zone), ...(zone ? { zone } : {}), ...(when !== "past" && when.after ? { after: true } : {}) }, a); }
      }
    }
    if (/\breminders?\b/i.test(said) || /\b(?:cancel|stop|don'?t)\b.*\bremind/i.test(said)) {
      if (/\b(?:cancel|delete|remove|clear|drop|forget|stop|don'?t\s+remind)\b/i.test(said) && !/\blet me forget\b/i.test(said)) return this.cancel(said, a);
      if (/\b(?:what|which|show|list|any|see|do i have|got)\b/i.test(said) && !/\b(?:set|make|create)\b/i.test(said)) {
        const mine = this.mine(a);
        return mine.length ? mine.slice(0, 10).map(r => this.line(r, a)).join("\n") : a.place.kind === "server" ? pick(["none in here", "u got none in here"]) : pick(["u got no reminders", "none, u never asked me for any"]);
      }
    }
    const ask = parseReminder(said, this.botName, a.now, this.saved.zones[a.userId]);
    if (!ask) return null;
    if (ask === "someone") return "i only remind whoever asks. tell them to ask me";
    if (ask === "repeating") return "i can do every day, every weekday, every week or every month, not more often than that";
    return this.keep(ask, a);
  }

  private keep(ask: Ask, a: Asker): string {
    if (hasSlur(ask.what)) return insteadOfSlur();
    if (ask.at === "past") return pick(["that already passed, give me another time", "bro that time's gone already, when"]);
    if (!ask.at) {
      this.waiting.set(this.key(a), { ask, until: a.now.getTime() + 5 * 60_000 });
      return pick(["when", "what time", "at what time", "ok when tho", "gimme a time"]);
    }
    if (ask.at.getTime() - a.now.getTime() > YEAR) return "thats over a year away, ask me closer to it";
    if (this.saved.reminders.filter(r => r.userId === a.userId).length >= MAX_EACH) return `u already got ${MAX_EACH} reminders, cancel some first`;
    this.saved.reminders.push({ id: this.saved.nextId++, userId: a.userId, place: a.place, at: ask.at.getTime(), made: a.now.getTime(), what: ask.what, lead: ask.lead, ...(ask.forAll && a.place.kind === "server" ? { forAll: true } : {}), ...(ask.every ? { every: ask.every } : {}), ...(ask.zone ? { zone: ask.zone } : {}), ...(ask.after ? { after: true } : {}) });
    this.save();
    const t = a.time(ask.at, a.now, ask.zone), at = ask.every ? `every ${ask.every}, starting ${t}` : /^(?:tomorrow|\p{L}{3},)/u.test(t) ? t : "at " + t;
    const who = ask.forAll && a.place.kind === "server" ? "yall" : "u";
    return pick(["got {who}, {at}", "bet, {at}", "aight {at}", "ok ill ping {who} {at}", "say less, {at}", "ill bug {who} {at}", "done, {at}", "noted, {at}"]).replace("{who}", who).replace("{at}", at);
  }

  private cancel(said: string, a: Asker): string {
    const mine = this.mine(a);
    if (!mine.length) return a.place.kind === "server" ? "nothing to cancel in here" : pick(["u got no reminders to cancel", "nothing to cancel"]);
    const about = (said.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []).filter(w => !/^(?:cancel|delete|remove|clear|drop|forget|stop|don|dont|remind|reminders?|the|that|about|all|every|everything|please|pls|asa|can|you|for|and|yo|hey)$/.test(w));
    const named = mine.filter(r => about.some(w => r.what.toLowerCase().includes(w)));
    const gone = /\b(?:all|every(?:thing)?|reminders)\b/i.test(said) && !named.length ? mine : named.length ? named : mine.length === 1 ? mine : [];
    if (!gone.length) return "which one\n" + mine.slice(0, 10).map(r => this.line(r, a)).join("\n");
    this.saved.reminders = this.saved.reminders.filter(r => !gone.includes(r));
    this.save();
    return gone.length === 1 ? `ok, not reminding u${gone[0]!.what ? ` ${gone[0]!.lead === "to" ? "to" : "about"} ${gone[0]!.what}` : ""}` : `ok, all ${gone.length} are gone`;
  }

  /** What she says when it's time. `who` is a ping in the server and nothing in private. */
  static due(r: Reminder, who: string, now: number, random = Math.random()): string {
    const hey = who ? who + " " : "", late = now - r.at > LATE ? "i was offline so this is late. " : "";
    if (!r.what) return late + hey + pick(["u told me to ping u", "this is ur reminder"], random);
    return late + hey + (r.lead === "to" ? pick([`time to ${r.what}`, `go ${r.what}`, `u wanted to ${r.what}, its time`], random) : pick([`dont forget: ${r.what}`, `reminder: ${r.what}`], random));
  }

  private sending = false;
  /** Sends what's due. "gone": they left, so it's dropped. One that can't be sent is tried again for a while, then dropped. */
  async sendDue(send: (r: Reminder, text: (who: string) => string) => Promise<void | "gone">, now = Date.now()): Promise<void> {
    if (this.sending) return;
    this.sending = true;
    try {
      for (const r of this.saved.reminders.filter(r => r.at <= now)) {
        try {
          const gone = await send(r, who => Planner.due(r, who, now)) === "gone";
          if (r.every && !gone) { r.at = fromWall(nextTime(toWall(new Date(r.at), r.zone), r.every, toWall(new Date(now), r.zone)), r.zone).getTime(); delete r.tries; }
          else this.saved.reminders = this.saved.reminders.filter(x => x !== r);
        } catch (err) {
          r.tries = (r.tries || 0) + 1;
          console.warn(`Reminder ${r.id} couldn't be sent (try ${r.tries}):`, (err as Error).message);
          if (r.tries >= 40) this.saved.reminders = this.saved.reminders.filter(x => x !== r);
        }
        this.save();
      }
    } finally { this.sending = false; }
  }

  // ---- Birthdays ----

  private birthday(said: string, a: Asker): string | null {
    const text = said.replace(/[’]/g, "'");
    if (!/\b(?:birthday|bday|b-day|born)\b/i.test(text)) return null;
    if (/\b(?:forget|delete|remove|don'?t\s+(?:post|say|announce))\s+(?:about\s+)?my\s+(?:birthday|bday|b-day)\b/i.test(text)) return this.removeBirthday(a.userId) ? "ok, forgot it" : "i dont have ur birthday";
    const own = text.match(/\b(?:my\s+(?:birthday|bday|b-day)(?:\s+is|'s|s)?|i\s+was\s+born|i'?m\s+born)\s*(?:on\s+)?(?:the\s+)?[:,]?\s*(.{3,30})/i);
    if (own && !/\?\s*$/.test(text)) {
      const day = /^(?:today|tomorrow|tmrw?)\b/i.test(own[1]!) ? new Date(a.now.getFullYear(), a.now.getMonth(), a.now.getDate() + (/^today/i.test(own[1]!) ? 0 : 1)) : null;
      const date = day ? { month: day.getMonth() + 1, day: day.getDate(), found: "" } : parseDate(own[1]!);
      // "my birthday is on a friday", "my bday plans are march 3": only a date said right away counts.
      if (!date || (date.found && !own[1]!.trimStart().toLowerCase().startsWith(date.found.toLowerCase()))) return null;
      if (a.place.kind !== "server") return `what u tell me in here stays in here. say it in the server or use /birthday there if u want me to post it`;
      this.setBirthday(a.userId, date.month, date.day, a.place.channelId, day && /^today/i.test(own[1]!) ? a.now : undefined);
      return day && /^today/i.test(own[1]!) ? "happy birthday 🎂 im remembering that" : pick(["{d}, got it", "ok {d}, im remembering that", "{d}, noted", "bet, {d}. ill say something that day"]).replace("{d}", dateName(date.month, date.day));
    }
    if (a.place.kind !== "server" || !a.names) return null;
    if (/\b(?:whose|who's|whos|who|when's|whens|when)\b.*\b(?:next)\b/i.test(text)) return this.birthdayList(a.names, a.now, 1) || "nobody's told me their birthday yet";
    const asked = text.match(/\bwhen(?:'?s|\s+is|\s+was)?\s+(?:is\s+)?(?:(my)|<@!?(\d+)>|@?([\p{L}\p{N}_. ]{2,30}?)(?:'s|s)?)\s+(?:birthday|bday|b-day)\b/iu);
    if (!asked) return null;
    const id = asked[1] ? a.userId : asked[2] || [...a.names].find(([, n]) => n.toLowerCase() === asked[3]!.toLowerCase() || n.toLowerCase().split(/\s+/)[0] === asked[3]!.toLowerCase())?.[0];
    if (!id) return null;
    const b = this.saved.birthdays[id], who = asked[1] ? "u" : (a.names.get(id) || "they");
    return b ? dateName(b.month, b.day) : asked[1] ? "u never told me" : `idk, ${who} never told me`;
  }

  /** `today` when they said it on the day itself: she just congratulated them, so she doesn't again. */
  setBirthday(userId: string, month: number, day: number, channelId: string, today?: Date) {
    const old = this.saved.birthdays[userId];
    this.saved.birthdays[userId] = { month, day, channelId, ...(today ? { posted: today.getFullYear() } : old && old.month === month && old.day === day && old.posted ? { posted: old.posted } : {}) };
    this.save();
  }
  removeBirthday(userId: string): boolean {
    const had = !!this.saved.birthdays[userId];
    delete this.saved.birthdays[userId];
    if (had) this.save();
    return had;
  }
  /** Someone opted out: everything about them goes. */
  forget(userId: string) {
    this.saved.reminders = this.saved.reminders.filter(r => r.userId !== userId);
    delete this.saved.birthdays[userId];
    delete this.saved.zones[userId];
    this.save();
  }
  set birthdayChannel(id: string | undefined) { this.saved.birthdayChannel = id; this.save(); }
  get birthdayChannel() { return this.saved.birthdayChannel; }

  birthdayPeople() { return Object.keys(this.saved.birthdays); }
  /** Soonest first. Only people still in the server. */
  birthdayList(names: Map<string, string>, now: Date, limit = 25): string {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const next = (b: Birthday) => { const d = new Date(now.getFullYear(), b.month - 1, b.day); return d < today ? new Date(now.getFullYear() + 1, b.month - 1, b.day) : d; };
    return Object.entries(this.saved.birthdays).filter(([id]) => names.has(id)).sort(([, x], [, y]) => next(x).getTime() - next(y).getTime()).slice(0, limit)
      .map(([id, b]) => `${names.get(id)}: ${dateName(b.month, b.day)}`).join("\n");
  }

  /** Whose birthday it is and hasn't been said yet, from 10 in the morning. */
  birthdaysDue(at: Date): { userId: string; channelId: string }[] {
    return Object.entries(this.saved.birthdays).filter(([id, b]) => {
      const now = toWall(at, this.saved.zones[id]);
      // February 29th comes on the 28th in years that don't have it.
      const leap = new Date(now.getFullYear(), 2, 0).getDate() === 29;
      return now.getHours() >= 10 && b.posted !== now.getFullYear() && b.month === now.getMonth() + 1 && (b.day === now.getDate() || (!leap && b.month === 2 && b.day === 29 && now.getDate() === 28));
    })
      .map(([userId, b]) => ({ userId, channelId: this.saved.birthdayChannel || b.channelId }));
  }
  birthdayPosted(userId: string, now: Date) { const b = this.saved.birthdays[userId]; if (b) { b.posted = toWall(now, this.saved.zones[userId]).getFullYear(); this.save(); } }
}

const WISHES = ["happy birthday {} 🎂 ur old now", "its {}'s birthday, everyone be nice for once 🎂", "happy birthday {} 🎂 games are on u tonight", "yo its {}'s birthday 🎂 say something nice or else", "happy birthday {} 🎂 another year and still here with us", "{} got older today 🎂 happy birthday"];
export function birthdayWish(userId: string, random = Math.random()): string { return pick(WISHES, random).replace("{}", `<@${userId}>`); }
