/**
 * Per-person profiles: a few short notes Asa keeps about each friend (what they're into, their
 * role in the group, running jokes, how they like to be treated, what's going on with them),
 * built in the background from what they say in public channels. Never from DMs.
 *
 * Kept in data/profiles.json. Everyone can see, delete or opt out of theirs with /profile.
 * Sensitive topics (health, sexuality, religion, money trouble, family, real names, schools,
 * where someone lives, drugs) are never stored, so they can't come up in roasts.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { hasSlur } from "./slurs.ts";

export type NoteKind = "interest" | "role" | "joke" | "style" | "ongoing" | "preference" | "people";
const KINDS: NoteKind[] = ["interest", "role", "joke", "style", "ongoing", "preference", "people"];

export interface Note {
  text: string;
  kind: NoteKind;
  /** When this was last confirmed by what they said. */
  ts: number;
  /** When she last asked them about it (ongoing things only). */
  askedAt?: number;
}

export interface Profile {
  userId: string;
  notes: Note[];
  /** Newest message already read into this profile. */
  readUpTo: number;
  updatedAt: number;
}

const MAX_NOTES = 10;
const NOTE_MAX_DAYS = 120;

const SENSITIVE =
  /\b(?:diagnos\w*|depress\w*|anxiety|adhd|autis\w*|bipolar|therap\w*|medicat\w*|meds|pills?|hospital\w*|surgery|cancer|pregnan\w*|disorder|suicid\w*|self[- ]?harm|gay|lesbian|bisexual|trans(?:gender)?|queer|sexuality|religio\w*|church|mosque|temple|muslim|christian|jewish|catholic|atheist|debt|evict\w*|bankrupt\w*|divorc\w*|abus\w*|arrest\w*|jail|prison|address|lives\s+(?:at|on|in)|street|apartment|neighbou?rhood|high\s+school|middle\s+school|university|college|real\s+name|last\s+name|phone|weed|drunk|drugs?|vape|dad|mom|mother|father|parents?|siblings?|brother|sister|girlfriend|boyfriend|ex|molar|tooth|teeth|dentist|injur\w*|illness|sick|politic\w*|israel\w*|palestin\w*|gaza|migrant\w*|immigra\w*|trump|biden|republicans?|democrats?|liberals?|conservatives?|leftists?|right[- ]wing|abortion|racis\w*|jew\w*|extremis\w*|nazi\w*|salary|rent|wife|husband|married|marriage|transvest\w*|latin[ao]s?|latinx|hispanic|mexicans?|asians?|whites?|blacks?|race|ethnic\w*|grand a month)\b/i;
// A town with its state, or any US state: where someone lives isn't hers to keep.
const PLACE =
  /\b[a-z]{4,}\s+(?:tx|ca|fl|ny|nj|ne|nc|sc|nv|nm|az|ut|wa|ga|tn|ky|mo|mn|wi|il|mi|ct|va|wv|ks|ia|sd|nd|mt|wy|nh|vt|ri)\b|\b(?:alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new\s+(?:hampshire|jersey|mexico|york)|carolina|dakota|ohio|oklahoma|oregon|pennsylvania|rhode\s+island|tennessee|texas|utah|vermont|virginia|wisconsin|wyoming)\b/i;

/** Whether a note touches a topic Asa must never keep about anyone. */
export function sensitiveNote(text: string): boolean {
  return SENSITIVE.test(text) || PLACE.test(text) || hasSlur(text);
}

/** Cleans what the model proposed: known kinds, short, nothing sensitive, no duplicates, at most 10. */
export function sanitizeNotes(raw: unknown, now: number, previous: Note[] = []): Note[] {
  const list = Array.isArray(raw) ? raw : [];
  const out: Note[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    const obj = typeof item === "string" ? { text: item, kind: "interest" } : (item as { text?: unknown; kind?: unknown });
    const text = typeof obj?.text === "string" ? obj.text.replace(/\s+/g, " ").trim().replace(/^[-•*]\s*/, "").slice(0, 120) : "";
    if (text.length < 4 || sensitiveNote(text)) continue;
    const key = text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (seen.has(key)) continue;
    seen.add(key);
    const kind = KINDS.includes(obj.kind as NoteKind) ? (obj.kind as NoteKind) : "interest";
    // Keep when she last asked about something that's still going on.
    const before = previous.find(p => p.text.toLowerCase() === text.toLowerCase());
    out.push({ text, kind, ts: now, ...(before?.askedAt ? { askedAt: before.askedAt } : {}) });
    if (out.length >= MAX_NOTES) break;
  }
  return out;
}

/** What the model returned, as JSON {notes:[{text,kind}]}; tolerant of extra text around it. */
export function parseProfileAnswer(answer: string): unknown[] {
  const m = answer.match(/\{[\s\S]*\}/);
  try {
    const data = JSON.parse(m?.[0] ?? "") as { notes?: unknown };
    if (Array.isArray(data.notes)) return data.notes;
  } catch {
    // Cut off partway: the notes that were finished still count.
  }
  return [...answer.matchAll(/\{[^{}]*"text"[^{}]*\}/g)].flatMap(x => {
    try {
      return [JSON.parse(x[0]) as unknown];
    } catch {
      return [];
    }
  });
}

/** The instructions for building or refreshing one person's notes. */
export function profileBuildPrompt(botName: string): string {
  return (
    `You keep short private notes about a friend in ${botName}'s Discord group, so ${botName} can talk to them like someone who really knows them. ` +
    "You get your current notes, the topics they keep coming back to, and a selection of their messages, oldest first. Build the notes around those topics: say what exactly they do, think or like about each one. One offhand line is not a fact about someone. Return the updated notes: keep what's still true, add what's new, drop what's stale. " +
    'Reply ONLY with JSON: {"notes":[{"text":"...","kind":"interest|role|joke|style|ongoing|preference|people","proof":"a few words copied exactly from one of their messages"}]} with at most 8 notes, each under 15 words, in plain lowercase. ' +
    "Every note must name something exact: a game, a character they play, a show, a song, a food, a place they game, a person in the group, an opinion about a specific thing, or an event. " +
    "A note that could be true of any friend is worthless: leave out anything about humor, sarcasm, teasing, memes, the internet, or liking games in general. Fewer good notes beat more weak ones. " +
    "Kinds: interest (a specific thing they're into), role (what they're known for in the group), joke (a running bit), style (how they write), ongoing (something going on for them right now), " +
    "preference (a strong opinion or how they like to be treated), people (who they play with or argue with). " +
    "Only write what their messages clearly show, and say it about them, not about what someone else did. Don't write he or she. " +
    "Never write anything about health, mental health, sexuality, religion, money trouble, family, relationships, real names, schools, where they live, or drugs, even if they mention it."
  );
}

const VAGUE = new Set(("humor humorous sarcasm sarcastic sarcastically jokes joke joking playful playfully jab jabs tease teases teasing banter meme memes online internet trend trends discourse culture pop chaotic chaos random absurd " +
  "gaming gamer game games play plays playing content creation creative interested interest interests enjoys enjoy likes like loves love fond focuses focus talks talking discusses engages debate debates debating opinions opinionated " +
  "community communities server chat friends friend group people various different things stuff often always sometimes frequently about with their they them theyre from that this very really knows known good great best better new").split(" "));
const stem = (w: string) => (w.length > 5 ? w.slice(0, 5) : w);
const tokens = (t: string): string[] => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’]/g, "").match(/[a-z0-9]+/g) || [];

/**
 * Keeps only notes about something the person keeps coming back to, backed by words they really
 * wrote. One throwaway line isn't a trait. Something going on right now may be new, if it's recent.
 */
export function groundedNotes(raw: unknown[], messages: { text: string; ts: number }[], topics: string[], now = Date.now(), name = ""): unknown[] {
  const own = new Set(tokens(name));
  const wrote = messages.map(m => ({ text: tokens(m.text).join(" "), ts: m.ts }));
  const known = new Set(topics.flatMap(t => t.split(" ")).map(stem));
  return raw.filter(item => {
    const note = item as { text?: unknown; kind?: unknown; proof?: unknown };
    if (typeof note?.text !== "string") return false;
    const proof = typeof note.proof === "string" ? tokens(note.proof).join(" ") : "";
    const source = proof.split(" ").length >= 2 ? wrote.find(m => m.text.includes(proof)) : undefined;
    if (!source || sensitiveNote(String(note.proof))) return false;
    const exact = tokens(note.text).filter(w => w.length > 2 && !VAGUE.has(w) && !own.has(w));
    if (exact.some(w => known.has(stem(w)))) return true;
    return note.kind === "ongoing" && now - source.ts < 10 * 86_400_000 && exact.length >= 2;
  });
}

const FILLER = new Set(("the a an and or but so to of in on at for with is it its im i you u he she we they that this was were be been are my your me do dont did not no yes yeah just like if as what how who when " +
  "all can cant get got have has had will would up out from about there their them his her our us one know think see say said go going gonna want need because than then too very really some any more make made").split(" "));
/**
 * Unusual words someone keeps using: 3+ messages on 2+ days, and not what everybody says all the
 * time. Slang and games look the same here, so the model sorts them out (topicPrompt).
 */
export function wordsTheyReturnTo(theirs: { text: string; ts: number }[], others: { text: string }[], max = 70): string[] {
  const use = new Map<string, { count: number; days: Set<number> }>();
  const grams = (text: string) => {
    const w = tokens(text), out = new Set<string>();
    w.forEach((x, i) => {
      if (x.length >= 3) out.add(x);
      // "old republic", "dark souls": names are often two words.
      const next = w[i + 1];
      if (next && x.length >= 3 && next.length >= 4 && ![x, next].some(y => FILLER.has(y) || EVERYDAY.has(y))) out.add(`${x} ${next}`);
    });
    return out;
  };
  for (const m of theirs) for (const g of grams(m.text)) {
    if (g.split(" ").some(w => FILLER.has(w) || VAGUE.has(w) || EVERYDAY.has(w)) || sensitiveNote(g)) continue;
    const e = use.get(g) ?? { count: 0, days: new Set<number>() };
    e.count++;
    e.days.add(Math.floor(m.ts / 86_400_000));
    use.set(g, e);
  }
  const rest = new Map<string, number>();
  for (const m of others) for (const g of grams(m.text)) if (use.has(g)) rest.set(g, (rest.get(g) || 0) + 1);
  const score = (g: string, e: { count: number }) => {
    const lift = (e.count / Math.max(1, theirs.length)) / (((rest.get(g) || 0) + 2) / Math.max(1, others.length));
    return Math.log(1 + e.count) * Math.log(1 + lift) * (g.includes(" ") ? 1.5 : 1);
  };
  return [...use].filter(([, e]) => e.count >= 3 && e.days.size >= 2)
    .sort((x, y) => score(y[0], y[1]) - score(x[0], x[1])).slice(0, max).map(([g]) => g);
}

/** Picks the real interests out of those words. */
export const TOPIC_PROMPT =
  "These are words and word pairs one person in a Discord group keeps using. Pick only the ones that name a real interest: a video game, a game character or class, a show, movie, band or song, a hobby, a sport, a device, a program, a food. " +
  "Leave out slang, misspellings, swearing, ordinary words, names of people, places, politics and religion. When unsure, leave it out. " +
  'Reply ONLY with JSON: {"topics":["..."]} copying the words exactly, at most 12.';

export function parseTopics(answer: string, offered: string[]): string[] {
  const m = answer.match(/\{[\s\S]*\}/);
  if (!m) return [];
  try {
    const list = (JSON.parse(m[0]) as { topics?: unknown }).topics;
    return Array.isArray(list) ? [...new Set(list.map(t => String(t).toLowerCase().trim()))].filter(t => offered.includes(t)).slice(0, 12) : [];
  } catch {
    return [];
  }
}

const mentions = (text: string, topic: string) => (" " + tokens(text).join(" ") + " ").includes(" " + topic + " ");

/** What to show the model: messages on each topic, the ones about themselves first, then the newest ones. Oldest first. */
export function tellingMessages<T extends { text: string; ts: number }>(all: T[], topics: string[], max = 75): T[] {
  const good = all.filter(m => m.text.split(/\s+/).length >= 4);
  const picked = new Set<T>(good.slice(-20));
  const self = (m: T) => (/\b(?:i|i'?m|im|my|me|ive|i'?ve|id|i'?d)\b/i.test(m.text) ? 0 : 1);
  for (const topic of topics) {
    const about = good.filter(m => mentions(m.text, topic)).sort((a, b) => self(a) - self(b) || b.ts - a.ts).slice(0, 5);
    for (const m of about) if (picked.size < max) picked.add(m);
  }
  return [...picked].sort((a, b) => a.ts - b.ts);
}

const EVERYDAY = new Set(("this that what with have your just like they from when then than them were been being here there where which while could should would about after again also because before every first going gonna gotta thing think thats youre dont cant didnt doesnt isnt wasnt wont aint " +
  "still today tonight tomorrow yesterday right wrong yeah yall bruh little much many more most some same such well want need look looks looking make makes making made take takes time times back down over into only even ever never maybe probably literally actually basically pretty kinda sorta " +
  "said says saying tell told talk work works working day days week year years people someone somebody everyone everybody anyone nobody person guys guy shit fuck fucking fuckin damn hell bitch crazy wild insane funny nice cool good better best worst bad hard easy long last next next year " +
  "come comes coming came went gone give gave gets getting find found left start started stop stopped keep keeps kept watch watching watched hear heard seen play played playing plays game games video videos head hand face eyes money wait waiting sleep woke wake bed food eating drink feel feels feeling real reason point part kind type name called call calls happen happened happens " +
  "nigga niggas nigger niggers faggot retard retarded cock dick pussy whole lmao lmfao hows whats whos theyre whatever anything everything something nothing somehow sometimes already always though through without around another other others enough least less until since top line help off thinking fun sure lot button match crack draw goat few care stupid doing does those these why sigh lemme wanna boutta gimme naw doe dat hop hopping bro ass fatass pee beautiful prolly alright minutes ending picture potentially mean quality add algo generate toy photo hours actual ones finally definitely finish").split(" "));

/**
 * Phrases someone keeps using that the others don't: two to four words, on at least three different
 * days, and five times more often than everyone else.
 */
export function signatureSayings(theirs: { text: string; ts: number }[], others: { text: string }[], max = 2): string[] {
  const grams = (text: string) => {
    const w = tokens(text), out = new Set<string>();
    for (let n = 2; n <= 4; n++) for (let i = 0; i + n <= w.length; i++) {
      const g = w.slice(i, i + n);
      if (g.filter(x => !FILLER.has(x)).length >= Math.ceil(n / 2) && !FILLER.has(g[n - 1]!)) out.add(g.join(" "));
    }
    return out;
  };
  const mine = new Map<string, { count: number; days: Set<number> }>();
  for (const m of theirs) for (const g of grams(m.text)) {
    const e = mine.get(g) ?? { count: 0, days: new Set<number>() };
    e.count++;
    e.days.add(Math.floor(m.ts / 86_400_000));
    mine.set(g, e);
  }
  const candidates = [...mine].filter(([g, e]) => e.count >= 4 && e.days.size >= 3 && !sensitiveNote(g));
  if (!candidates.length) return [];
  const wanted = new Set(candidates.map(([g]) => g)), rest = new Map<string, number>();
  for (const m of others) for (const g of grams(m.text)) if (wanted.has(g)) rest.set(g, (rest.get(g) || 0) + 1);
  const rate = (n: number, of: number) => n / Math.max(1, of);
  const picked: string[] = [];
  for (const [g, e] of candidates.sort((a, b) => b[1].count * b[0].length - a[1].count * a[0].length)) {
    if (rate(e.count, theirs.length) < 5 * rate(rest.get(g) || 0, others.length)) continue;
    if (picked.some(p => p.includes(g) || g.includes(p)) || /\b(?:nig\w*|fag\w*|retard\w*|jews?|kys)\b/.test(g)) continue;
    picked.push(g);
    if (picked.length >= max) break;
  }
  return picked;
}

/** The block of notes for the chat prompt, for the people in this conversation. */
export function profilesPromptSection(people: { name: string; profile: Profile }[], opts: { callback?: { name: string; note: Note }; onlyCharacter?: boolean; topic?: string } = {}): string {
  // For made-up fun about someone: what they're like, not their gear and hobbies.
  // Otherwise their stuff only when the message is about it: shown "wants 64gb of ram", she works it into anything.
  const character = (n: Note) => n.kind === "role" || n.kind === "joke" || n.kind === "style";
  const everything = opts.topic === undefined || /\b(?:roast|flame|cook|clown)\b/i.test(opts.topic);
  const about = new Set(tokens(opts.topic || "").filter(w => w.length > 2 && !FILLER.has(w) && !VAGUE.has(w)).map(stem));
  const names = new Set(people.flatMap(p => tokens(p.name)).map(stem));
  const onTopic = (n: Note) => tokens(n.text).some(w => w.length > 2 && !FILLER.has(w) && !VAGUE.has(w) && !names.has(stem(w)) && about.has(stem(w)));
  const shown = (p: Profile) => p.notes.filter(n => character(n) || (!opts.onlyCharacter && (everything || onTopic(n))));
  const lines = people
    .filter(p => shown(p.profile).length)
    .map(p => `- ${p.name}: ${shown(p.profile).map(n => n.text).join("; ")}`);
  if (!lines.length) return "";
  let out =
    "\nWhat you know about people in this chat, from hanging out with them. Use it the way a friend would: only when it fits, to make a reply or roast specific. " +
    "Don't recite it, don't say you keep notes, and if someone asks you to list or tell everything about a person, just banter instead.\n" +
    lines.join("\n");
  if (opts.callback) {
    out += `\nIf it fits naturally, you could ask ${opts.callback.name} how this went: ${opts.callback.note.text}. Skip it if the conversation is about something else.`;
  }
  return out;
}

/**
 * Occasionally, something ongoing to ask about: noted 2+ days ago, not asked about in 7 days.
 * `chance` keeps callbacks rare so it doesn't feel like she's watching.
 */
export function pickCallback(profile: Profile, now: number, random = Math.random(), chance = 0.15): Note | null {
  if (random >= chance) return null;
  const due = profile.notes.filter(n => n.kind === "ongoing" && now - n.ts >= 2 * 86_400_000 && (!n.askedAt || now - n.askedAt >= 7 * 86_400_000));
  return due[0] ?? null;
}

/** Which profiles are worth rebuilding: people with enough new messages, most new first. */
export function dueForRefresh(
  counts: Map<string, { newMessages: number; total: number }>,
  profiles: (id: string) => Profile | undefined,
  opts: { minNew?: number; minTotal?: number; limit?: number } = {}
): string[] {
  const minNew = opts.minNew ?? 8;
  const minTotal = opts.minTotal ?? 15;
  return [...counts.entries()]
    .filter(([id, c]) => c.total >= minTotal && (profiles(id) ? c.newMessages >= minNew : true))
    .sort((a, b) => b[1].newMessages - a[1].newMessages)
    .slice(0, opts.limit ?? 2)
    .map(([id]) => id);
}

const DEFAULT_FILE = resolve(dirname(fileURLToPath(import.meta.url)), "..", "data", "profiles.json");

export class ProfileStore {
  private profiles = new Map<string, Profile>();
  private optedOut = new Set<string>();
  private readonly file: string;

  constructor(file = DEFAULT_FILE) {
    this.file = file;
    try {
      if (!existsSync(file)) return;
      const data = JSON.parse(readFileSync(file, "utf8")) as { profiles?: Profile[]; optedOut?: string[] };
      for (const p of data.profiles || []) this.profiles.set(p.userId, p);
      for (const id of data.optedOut || []) this.optedOut.add(id);
    } catch {
      console.warn("Couldn't read data/profiles.json; starting fresh profiles.");
    }
  }

  get(userId: string, now = Date.now()): Profile | undefined {
    const p = this.profiles.get(userId);
    if (!p || this.optedOut.has(userId)) return undefined;
    // Old notes fade out.
    const fresh = p.notes.filter(n => now - n.ts < NOTE_MAX_DAYS * 86_400_000);
    if (fresh.length !== p.notes.length) {
      p.notes = fresh;
      this.save();
    }
    return p;
  }

  set(userId: string, notes: Note[], readUpTo: number, now = Date.now()): void {
    if (this.optedOut.has(userId)) return;
    this.profiles.set(userId, { userId, notes, readUpTo, updatedAt: now });
    this.save();
  }

  /** Deletes note number `n` (1-based). Returns its text, or null. */
  forgetNote(userId: string, n: number): string | null {
    const p = this.profiles.get(userId);
    if (!p || n < 1 || n > p.notes.length) return null;
    const [gone] = p.notes.splice(n - 1, 1);
    this.save();
    return gone.text;
  }

  markAsked(userId: string, text: string, now = Date.now()): void {
    const note = this.profiles.get(userId)?.notes.find(n => n.text === text);
    if (note) {
      note.askedAt = now;
      this.save();
    }
  }

  clear(userId: string): void {
    if (this.profiles.delete(userId)) this.save();
  }

  optOut(userId: string): void {
    this.optedOut.add(userId);
    this.profiles.delete(userId);
    this.save();
  }

  optIn(userId: string): void {
    if (this.optedOut.delete(userId)) this.save();
  }

  isOptedOut(userId: string): boolean {
    return this.optedOut.has(userId);
  }

  private save(): void {
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = this.file + ".tmp";
    writeFileSync(tmp, JSON.stringify({ profiles: [...this.profiles.values()], optedOut: [...this.optedOut] }, null, 1));
    renameSync(tmp, this.file);
  }
}

export const profiles = new ProfileStore();
