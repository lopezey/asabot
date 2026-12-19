/**
 * Asa's own opinions, so her favorite game is the same on Tuesday as it was on Monday. They live in
 * data/persona.txt, one per line, for the owner to edit; changes apply right away.
 *
 * She's only shown the lines that fit what's being said: anything always in her prompt ends up in
 * every reply. Asked for a favorite that isn't there, she picks one and it's added to the file.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_FILE = resolve(dirname(fileURLToPath(import.meta.url)), "..", "data", "persona.txt");

export const DEFAULT_PERSONA = `# Asa's opinions. Edit freely: changes apply right away, no restart needed.
#
# One per line:   what brings it up: her opinion
# Several ways to bring it up go on the same line, separated by commas.
# All the words of one of them have to be in the message.
# Delete a line to let her make up her own mind.

favorite game, best game ever: disco elysium
favorite food: spaghetti with extra garlic butter
anime: overrated except like three shows
pineapple pizza: a crime
dark souls 3 weapon, ds3 weapon: claymore, not even close
lag: people who blame lag just need to aim better
hop on: hates when people say hop on and then never hop on
mondays: mondays aren't the problem, the person complaining is

# She picked these herself when someone asked:
`;

export interface Opinion { topics: string[][]; label: string; text: string }

const words = (t: string) =>
  (t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’]/g, "").replace(/\bfavou?rites?\b|\bfavs?\b|\bfaves?\b/g, "favorite").match(/[a-z0-9]+/g) || [])
    .map(w => (w.length > 3 ? w.replace(/s$/, "") : w));

export function parsePersona(file: string): Opinion[] {
  const out: Opinion[] = [];
  for (const raw of file.split(/\r?\n/)) {
    const line = raw.trim();
    const at = line.indexOf(":");
    if (!line || line.startsWith("#") || at < 1) continue;
    const topics = line.slice(0, at).split(",").map(words).filter(t => t.length);
    const text = line.slice(at + 1).trim();
    if (topics.length && text) out.push({ topics, label: line.slice(0, at).split(",")[0]!.trim(), text: text.slice(0, 200) });
  }
  return out;
}

/** Her opinions that come up in this message, at most three. */
export function opinionsAbout(message: string, opinions: Opinion[]): Opinion[] {
  const said = new Set(words(message));
  return opinions.filter(o => o.topics.some(t => t.every(w => said.has(w)))).slice(0, 3);
}

export function opinionsPrompt(opinions: Opinion[]): string {
  if (!opinions.length) return "";
  return "\nYour own opinion on this, which never changes. Say it your own way, and only if it fits what they said: " +
    opinions.map(o => `about ${o.label}, ${o.text}`).join("; ") + ".";
}

/** She pasted a take from the file instead of saying it her own way. A favorite is supposed to match. */
export function readsFromFile(reply: string, opinions: Opinion[]): boolean {
  const said = words(reply).join(" ");
  return opinions.filter(o => !/^fav/i.test(o.label)).some(o => {
    const text = words(o.text).join(" ");
    const label = words(o.label).join(" ");
    return text.split(" ").length > 4 && said.includes(text) && said.length < text.length + label.length + 12;
  });
}

/** "whats ur favorite movie" -> "favorite movie", when they ask for hers. */
export function favoriteAsked(message: string): string | null {
  const m = message.toLowerCase().match(/\b(?:ur|your|u|you|asa'?s)\b.{0,12}?\bfav(?:ou?rite|e)?s?\s+((?:[a-z0-9'-]+\s*){1,3})/);
  const rest = m?.[1]?.replace(/\b(?:asa|bro|rn|tho|though|ever|right now|and|to|in|of|from|is|are|thing|one|person|member|friend|human|server)\b.*$/, "").trim();
  return rest ? `favorite ${rest}` : null;
}

export class Persona {
  private opinions: Opinion[] = [];
  private readAt = -1;
  private readonly file: string;

  constructor(file = DEFAULT_FILE) {
    this.file = file;
    try {
      if (!existsSync(file)) {
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, DEFAULT_PERSONA);
      }
    } catch {
      this.opinions = parsePersona(DEFAULT_PERSONA); // read-only data folder: the defaults still count
    }
  }

  /** Re-reads the file when it was edited. */
  private current(): Opinion[] {
    try {
      const changed = statSync(this.file).mtimeMs;
      if (changed !== this.readAt) {
        this.opinions = parsePersona(readFileSync(this.file, "utf8"));
        this.readAt = changed;
      }
    } catch {
      // Keep the last good version while the file is missing or being saved.
    }
    return this.opinions;
  }

  about(message: string): Opinion[] {
    return opinionsAbout(message, this.current());
  }

  /** Writes down a favorite she just came up with, so it's the same next time. */
  decide(message: string, reply: string): void {
    const topic = favoriteAsked(message);
    const text = reply.replace(/\s+/g, " ").trim();
    if (!topic || text.length < 3 || text.length > 160 || /\?|\b(?:don'?t have|no idea|not sure|idk)\b/i.test(text.replace(/’/g, "'"))) return;
    if (opinionsAbout(topic, this.current()).length) return;
    try {
      appendFileSync(this.file, `${topic}: ${text}\n`);
    } catch {
      console.warn("Couldn't save her new favorite to data/persona.txt.");
    }
  }
}

export const persona = new Persona();
