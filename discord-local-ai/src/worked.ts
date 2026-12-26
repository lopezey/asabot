/**
 * Her answers to real questions and jokes, away from her banter: short clean instructions, facts from
 * code where there are any, and a hidden working-out line only when she needs one. Telegram gets the
 * whole answer at once; on a call she starts talking at the first phrase.
 */
import { afterThinking, answerPrompt, bare, fixIt, JOKE_CHECK, jokePrompt, jokeSetup, maybeJoke, needsWorking, realQuestion, transcript, worthKnowing, type ChatLineLike } from "./smart.ts";
import { gameTips, maybeGameTip } from "./gametips.ts";
import { timesNote } from "./times.ts";
import { comeback } from "./puns.ts";
import { exactAnswer } from "./exact.ts";
import { hasOwnAngle } from "./policy.ts";
import { hasSlur } from "./slurs.ts";
import { phraseEnd } from "./local.ts";
import { formatSearchContext, needsWebSearch } from "./search.ts";
import type { SearchResult } from "./media.ts";
import type { Turn } from "./surfaces.ts";

/** Runs her model once with these instructions. */
export type AskOnce = (system: string, user: string, heat?: number, max?: number) => Promise<string>;
/** The same, word by word as it's written. */
export type AskLive = (system: string, user: string, heat?: number) => AsyncIterable<string>;
type Search = (query: string) => Promise<SearchResult[]>;
interface Working { memory?: string; results?: SearchResult[]; spoken?: boolean; signal?: AbortSignal }

/** A joke, a question with a right answer, or neither. Things shaped like a pun get a quick yes or no from her model. */
export async function kindOf(said: string, name: string, ask: AskOnce): Promise<"joke" | "question" | null> {
  if (jokeSetup(said, name)) return "joke";
  if (maybeJoke(said, name) && /^\W*yes\b/i.test(await ask(JOKE_CHECK, bare(said, name), 0, 3).catch(() => ""))) return "joke";
  return realQuestion(said, name) ? "question" : null;
}

/** Either a ready answer, or the instructions to get one. null when it's neither a question nor a joke. */
async function prepare(t: Turn, lines: ChatLineLike[], o: Working, ask: AskOnce, search: Search): Promise<string | { system: (found?: string) => string; chat: string; heat?: number } | null> {
  if (t.ready || t.notes !== undefined || t.opinions.length || hasOwnAngle(t.said, t.name, t.afterHers ? t.chat?.at(-1) || "" : "")) return null;
  const exact = exactAnswer(t.said, t.recent);
  if (exact) return exact;
  const times = jokeSetup(t.said, t.name) ? "" : timesNote([...lines.slice(-10), { speaker: t.speaker, text: t.said }]);
  const kind = times && realQuestion(t.said, t.name) ? "question" : await kindOf(t.said, t.name, ask);
  if (!kind) return null;
  const chat = transcript(lines, t.speaker, t.said, t.name);
  if (kind === "joke") return comeback(t.said, t.recent) || { system: () => jokePrompt(t.name, t.said), chat };
  let results = o.results || [];
  const tips = results.length ? null : await gameTips(t.said, lines.slice(-4).map(l => l.text), t.recent, (system, user) => ask(system, user, 0, 30), o.signal);
  if (tips?.ready) return tips.ready;
  if (!tips?.facts && !results.length && maybeGameTip(t.said) && needsWebSearch(t.said)) results = await search(t.said);
  const facts = (tips?.facts || "") + times;
  const aloud = o.spoken ? "\nWhat you say is spoken out loud in a call: one or two short sentences, no lists. Write numbers as digits." : "";
  return {
    chat, heat: 0.4,
    system: (found = "") => answerPrompt(t.name, (o.memory || "") + worthKnowing(chat) + facts + formatSearchContext(results) + found + aloud,
      !facts && needsWorking(t.said), !facts && !found && !fixIt(t.said, t.name))
  };
}

const LOOKED = "\nYou already looked it up: answer now.";
const wantsSearch = (text: string) => text.match(/^\s*\[\[\s*SEARCH\s*:\s*([^\]]+?)\s*\]\]\s*$/i)?.[1]?.trim();

/** The whole answer. "" when it's neither a question nor a joke, or nothing came of it: then she answers her usual way. */
export async function workedAnswer(t: Turn, lines: ChatLineLike[], o: Working, ask: AskOnce, search: Search): Promise<string> {
  const p = await prepare(t, lines, o, ask, search);
  if (!p || typeof p === "string") return p || "";
  const think = async (found = "") => afterThinking(await ask(p.system(found), p.chat, p.heat).catch(() => ""));
  let out = await think();
  const query = wantsSearch(out);
  if (query) out = process.env.WEB_SEARCH === "false" ? "" : await think(formatSearchContext(await search(query)) + LOOKED);
  out = out.replace(/\[\[\s*SEARCH\s*:[^\]]*\]\]/gi, "").trim();
  return hasSlur(out) ? "" : out;
}

/** What to say out loud of what her model writes: never the hidden line, and each phrase as soon as it's there. */
export async function* saidLive(chunks: AsyncIterable<string>): AsyncGenerator<string> {
  let raw = "", open = false;
  for await (const chunk of chunks) {
    raw += chunk;
    if (!open) {
      const at = raw.search(/(?:^|\n)\W*SAY:/);
      if (at >= 0) raw = raw.slice(raw.indexOf("SAY:", at) + 4);
      // Working it out, or too early to tell: wait for the SAY.
      else if (/^\s*(?:#|S(?:AY?)?$|$)/.test(raw)) continue;
      open = true;
    }
    // A search request, or nothing yet.
    if (/^\s*(?:\[|$)/.test(raw)) continue;
    raw = raw.trimStart();
    let cut: number;
    while ((cut = phraseEnd(raw)) > 0) {
      const phrase = raw.slice(0, cut).trim();
      raw = raw.slice(cut).trimStart();
      if (phrase) yield phrase;
    }
  }
  if (open && raw.trim()) yield raw.trim();
}

/** The same answer for a call, phrase by phrase. Yields nothing when she should answer her usual way. */
export async function* workedPhrases(t: Turn, lines: ChatLineLike[], o: Working, ask: AskOnce, live: AskLive, search: Search): AsyncGenerator<string> {
  const p = await prepare(t, lines, { ...o, spoken: true }, ask, search);
  if (!p) return;
  if (typeof p === "string") { yield* spokenPhrases(p); return; }
  let query: string | undefined;
  for await (const phrase of saidLive(live(p.system(), p.chat, p.heat))) {
    query = wantsSearch(phrase);
    if (query) break;
    if (!phrase.includes("[[")) yield* spokenPhrases(phrase);
  }
  if (!query || process.env.WEB_SEARCH === "false") return;
  const found = formatSearchContext(await search(query)) + LOOKED;
  for await (const phrase of saidLive(live(p.system(found), p.chat, p.heat))) if (!phrase.includes("[[")) yield* spokenPhrases(phrase);
}

/** "$26.25" and "y=-58" said the way a person would, one sentence at a time. */
export function spokenPhrases(text: string): string[] {
  const said = text.replace(/\*/g, "").replace(/\$(\d+)\.(\d{2})\b/g, (_, d: string, c: string) => +c ? `${d} dollars and ${+c} cents` : `${d} dollars`).replace(/\$(\d+)\b/g, "$1 dollars")
    .replace(/\by\s*=\s*/gi, "Y ").replace(/(^|\s)[-−](\d)/g, "$1negative $2").replace(/(\d)\s*%/g, "$1 percent").replace(/\s*[—–]\s*/g, ", ").replace(/&/g, " and ").replace(/\s+/g, " ").trim();
  return said.match(/(?:\d\.\d|[^.!?])+[.!?]*/g)?.map(p => p.trim()).filter(Boolean) || [];
}
