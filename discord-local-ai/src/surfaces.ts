/**
 * Voice calls and Telegram: the same Asa as in the Discord chat. Her rules, her favorites, a random
 * way of answering everyday banter, kindness when it's serious, and a second try when a reply
 * repeats itself. Memory, style and search results come from index.ts (the `middle` part).
 * Kept apart from index.ts so tools/surface-test.ts runs exactly these.
 */
import { generate, type Message } from "./local.ts";
import {
  systemPrompt, silverContext, textSystemPrompt, weirdMood, weirdMessage, readyComeback, turnNote,
  casualAngle, hasOwnAngle, asksAdvice, seriousMessage, soundsRepeated, asksHerTaste, asksAboutChat, asksToNameSomeone, cannedOrEcho,
  emptyComeback, strayScript, recitesInstructions, disagreesWithHer, dodgesRequest, aboutTheLost, someoneDied, withoutTheLost,
  unnamedThing, opinionOnNew, lineNaming, haventSeen, whichOne, dropCanned, saysOwnName, cleanChatReply, isSkip
} from "./policy.ts";
import { opinionsPrompt, readsFromFile, type Opinion } from "./persona.ts";
import { casualTurn } from "./style.ts";
import { hasSlur } from "./slurs.ts";
import { asksAboutPatch, keepToNotes, plainChange, patchCanned, patchOfWhat, patchNotes, patchPrompt, type PatchNotes } from "./patches.ts";

export interface Turn {
  name: string;
  speaker: string;
  said: string;
  /** Her last replies anywhere, newest last. */
  recent: string[];
  /** The ones before those: only the very same line counts. */
  older?: string[];
  opinions: Opinion[];
  /** They're answering what she just said. */
  afterHers?: boolean;
  /** Already answered without the model (a reminder). */
  ready?: string | null;
  /** What was said before this. */
  chat?: string[];
  /** The patch notes they're asking about, once looked up; null when there are none. */
  notes?: PatchNotes | null;
}

export const TELEGRAM_NOTE = "\nThis message came from Telegram on their phone. It's the same conversation as your Discord DMs with them.";

/** Everyday banter gets a random way of responding; questions, requests and weird messages don't. */
export function isBanter(t: Turn): boolean {
  return !t.notes && !weirdMessage(t.said) && !asksToNameSomeone(t.said) && !asksAboutChat(t.said) && !asksHerTaste(t.said) && casualTurn(t.said, "ok");
}

/** Puzzles and requests want an answer that holds up, not a creative one. */
export function heatFor(t: Turn): number | undefined {
  return t.notes ? 0.3 : isBanter(t) || weirdMessage(t.said) || asksAdvice(t.said) || casualTurn(t.said, "ok") ? undefined : 0.3;
}

/** What this one message calls for, on top of her rules. */
function extras(t: Turn, random: number): string {
  const arguing = !!t.afterHers && disagreesWithHer(t.said);
  return opinionsPrompt(t.opinions) + turnNote({ speaker: t.speaker, said: t.said, afterHers: t.afterHers, readIt: !!t.notes }, t.name) +
    (((isBanter(t) && !hasOwnAngle(t.said, t.name)) || seriousMessage(t.said)) && !arguing ? casualAngle(t.said, random, !!t.afterHers) : "");
}

/** What the second try is told when the first dodged a riddle. */
function fixNote(text: string, t: Turn): string {
  return dodgesRequest(text, t.said) ? "\nThey asked for a riddle: give one now, ending with the question." : "";
}

/** Copied, canned, or the same thing she just said to someone else. */
export function repeats(text: string, t: Turn, told: string): boolean {
  return emptyComeback(text) || dodgesRequest(text, t.said) || strayScript(text, t.said) || hasSlur(text) || recitesInstructions(text, told) || cannedOrEcho(text, t.said) || saysOwnName(text, t.name) ||
    readsFromFile(text, t.opinions) || (isBanter(t) && !seriousMessage(t.said) && soundsRepeated(text, t.recent, t.older));
}

/** The notes of the patch they're asking about: undefined when it isn't about a patch, null when there are none to read. */
export async function notesFor(said: string, name: string, chat: string[], signal?: AbortSignal): Promise<PatchNotes | null | undefined> {
  const thing = unnamedThing(said, name) || (patchOfWhat(said) ? "patch" : null);
  if (!asksAboutPatch(said) && !(thing && /^(?:patch|update)/.test(thing))) return undefined;
  const line = thing ? lineNaming(chat) : null;
  if (thing && !line) return undefined; // she asks which game
  return patchNotes(said, line, signal);
}

/** "the new patch": she asks which game, or says she hasn't seen it, instead of making something up. */
export function asksWhich(t: Turn): string | null {
  const thing = unnamedThing(t.said, t.name) || (patchOfWhat(t.said) ? "patch" : null);
  if (thing && !lineNaming(t.chat || [])) return whichOne(thing, t.recent);
  if (t.notes) return patchCanned(t.notes, t.said);
  if (opinionOnNew(t.said, t.name)) return haventSeen(t.said, t.recent);
  return t.notes === null ? patchCanned(null, t.said) : null;
}

// ---- Voice ----

/** `fixed` is what stays the same between messages, so it can be read once. */
export function voiceSystem(t: Turn, middle = "", fixed = ""): string {
  return systemPrompt(t.name, weirdMood(t.said, t.recent), fixed) + middle + (t.notes ? patchPrompt(t.notes, t.said) : "") + silverContext(t.said);
}

/** Answers that don't need the model. Rating friends' bodies gets one of the group's lines, never a name. Spoken, so no emoji. */
export function voiceCanned(t: Turn): string | null {
  if (t.ready) return t.ready;
  return readyComeback(t.said, t.recent).replace(/[\p{Extended_Pictographic}\uFE0F]/gu, "").trim() || asksWhich(t);
}

/**
 * Her spoken reply, phrase by phrase. If the first phrase is one she just used (same opener, a
 * canned line), it's dropped before anything is said and she tries once more from another angle.
 */
export async function* voiceStream(t: Turn, system: string, history: Message[], signal: AbortSignal, gen = generate): AsyncGenerator<string> {
  const canned = voiceCanned(t);
  if (canned) { yield canned; return; }
  const told = systemPrompt(t.name);
  let note = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const stop = new AbortController();
    const messages: Message[] = [{ role: "system", content: system + extras(t, Math.random()) + note }, ...history];
    let first = true, retry = false, spoke = false;
    const kind: string[] = [];
    try {
      for await (const phrase of gen(messages, AbortSignal.any([signal, stop.signal]))) {
        if (first) {
          first = false;
          if (attempt === 0 && repeats(phrase, t, told)) { retry = true; note = fixNote(phrase, t); stop.abort(); break; }
        }
        if (aboutTheLost(phrase, t.said)) continue;
        if (t.notes) {
          const kept = keepToNotes(phrase, t.notes, t.said);
          if (!kept) continue;
          spoke = true;
          yield dropCanned(kept);
          continue;
        }
        spoke = true;
        // Said phrase by phrase, so the something extra comes at the end.
        if (someoneDied(t.said)) kind.push(phrase);
        yield dropCanned(phrase);
      }
    } catch (err) {
      if (!retry) throw err;
    }
    if (!retry) {
      // Everything she had was about the person they lost: never leave them in silence.
      if (!first && !spoke) yield (t.notes && plainChange(t.notes, t.said)) || withoutTheLost("", t.said);
      const more = withoutTheLost(kind.join(" "), t.said).slice(kind.join(" ").length).replace(/^[.\s]+/, "");
      if (kind.length && more) yield more;
      return;
    }
  }
}

// ---- Telegram ----

export function telegramSystem(t: Turn, middle = "", fixed = ""): string {
  return textSystemPrompt(t.name, false, t.said, weirdMood(t.said, t.recent), fixed + TELEGRAM_NOTE) + middle + (t.notes ? patchPrompt(t.notes, t.said) : "");
}

/**
 * Her Telegram reply. `ask` runs the model with a system prompt (and does any web search) and
 * returns cleaned text.
 */
export async function telegramAnswer(t: Turn, system: string, ask: (system: string, heat?: number) => Promise<string>): Promise<string> {
  const ready = readyComeback(t.said, t.recent);
  if (ready) return ready;
  const which = asksWhich(t);
  if (which) return which;
  const told = textSystemPrompt(t.name, false, t.said, "") + TELEGRAM_NOTE;
  const heat = heatFor(t);
  const tidy = (text: string) => withoutTheLost(text, t.said);
  const out = tidy(await ask(system + extras(t, Math.random()), heat));
  const checked = async (text: string) => !t.notes ? text : factChecked(text, t.notes, t.said, () => ask(system + "\nYour last try said something the notes don't. Name one change, only what they say about it.", 0.2));
  if (!repeats(out, t, told)) return checked(out);
  // Shown her opinion again she'd read it out again, so that retry goes without it.
  const again = await ask(system + (readsFromFile(out, t.opinions) ? "" : opinionsPrompt(t.opinions)) +
    "\nWrite a fresh reply without copying previous messages." + extras({ ...t, opinions: [] }, Math.random()) + fixNote(out, t), heat).catch(() => "");
  return checked(again && !repeats(tidy(again), t, told) ? tidy(again) : dropCanned(out));
}

/** Her answer about a patch with only what the notes say; a second try if it's all mixed up, then the notes' own words. */
export async function factChecked(out: string, notes: PatchNotes, said: string, again: () => Promise<string>): Promise<string> {
  return keepToNotes(out, notes, said) || keepToNotes(await again().catch(() => ""), notes, said) || plainChange(notes, said) || out;
}

/**
 * Her take on a patch nobody asked about, from its notes. Empty when she has nothing usable; the
 * post still names the patch and links to it.
 */
export async function patchTake(notes: PatchNotes, name: string, ask: (messages: { role: "system" | "user"; content: string }[]) => Promise<string>): Promise<string> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await ask([{ role: "system", content: textSystemPrompt(name, false, "", "") + patchPrompt(notes, "") },
      { role: "user", content: JSON.stringify({ speaker: "the group", said: `${notes.game} just got a new patch, what changed` }) }]).catch(() => "");
    const take = keepToNotes(cleanChatReply(raw).replace(/\s*\n\s*/g, " ").trim(), notes, "");
    if (take && take.length <= 400 && !hasSlur(take) && !isSkip(take) && !saysOwnName(take, name)) return take;
  }
  return "";
}
