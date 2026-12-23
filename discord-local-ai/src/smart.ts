/**
 * Real questions and jokes get their own short instructions. Under her full banter rules and style
 * examples her model forgets to be right ("i work til 9" -> "8 is fine"), and it needs one line of
 * working out before it speaks, which is never sent.
 */
import { asksAboutChat, asksForAction, asksHerTaste, asksToNameSomeone, funAboutSomeone, seriousMessage, weirdMessage } from "./policy.ts";

export interface ChatLineLike { speaker: string; text: string; own: boolean }

const bare = (text: string, name: string) =>
  text.replace(/<@!?\d+>/g, " ").replace(/’/g, "'").replace(new RegExp(`^\\W*(?:(?:hey|yo|ok|so|bro|wait)\\W+)?@?${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b[\\s,:]*`, "i"), "").replace(/\s+/g, " ").trim();

const ASKS = new RegExp([
  "^(?:so\\s+|but\\s+|ok\\s+|and\\s+|wait\\s+)?(?:how|why|what|whats|what's|who|whos|who's|when(?=\\s+(?:is|are|do|does|did|was|were|will|should|can)\\b)|whens|where|wheres|which|is|are|does|do|did|can|could|should|would|will|am)\\b",
  "\\bhow\\s+(?:do|does|to|can|much|many|long|far|old|big)\\b", "\\b(?:what|which)\\s+(?:one|time|day)\\b", "\\b(?:should|am|can)\\s+i\\b", "\\bwhat\\s+(?:does|do|is|are|happens|if)\\b",
  "^if\\b.{4,120}\\b(?:what|whats|when|how|who|which|where)\\b", "\\bexplain\\b", "\\bback\\s+me\\s+up\\b", "\\bwho(?:'?s|\\s+is)\\s+right\\b", "\\bsettle\\s+(?:this|it|a)\\b", "\\bsplit\\s+\\$?\\d", "\\d\\s*(?:%|percent)\\s+(?:of\\s+\\$?\\d|tip\\b|off\\b)", "\\d\\s*[-+*/x]\\s*\\d", "\\bhelp\\s+me\\b"
].join("|"), "i");
/** "my pc keeps shutting off", "i put too much salt in my soup": wants a fix, not a bit. */
const PROBLEM = /\bmy\s+(?:\w+\s+){1,3}(?:keeps?|won'?t|wont|doesn'?t|doesnt|isn'?t|isnt|stopped|broke|crashe[sd]|is\s+(?:broken|stuck|frozen|leaking|lagging|overheating|not\s+\w+ing))\b|\bi\s+(?:put|added|used)\s+(?:way\s+)?too\s+(?:much|many)\b|\bi\s+(?:can'?t|cant)\s+(?:figure\s+out|get\s+(?:my|the|it|this)|connect|log\s*in|install)\b/i;
/** About her, or an invitation to mess around: that's banter, and her usual self answers it better. */
const ABOUT_HER = /\b(?:are|r|is|were|was|did|have|had|do|does|can|could|will|would|why)\s+(?:u|you)\b(?!\s+(?:rather|say|explain|split|tell|help|call|spell|know\s+(?:how|why|what|when|where|who)|crack|make|cook|fix|get\s+rid|do\s+(?:a|the))\b)|\b(?:ur|your|yourself|urself)\b|\b(?:u|you)\s+(?:good|ok|up|down|there|alive|real|think\s+of\s+me|like|love|hate|miss|want|feel)\b|\bwyd\b|\bwhat'?s\s+(?:up|good|poppin|new)\b|\bhow'?s\s+it\s+going\b/i;

/** A question or a problem with an answer that can be right or wrong. */
export function realQuestion(said: string, name: string): boolean {
  const t = bare(said, name);
  if (t.split(/\s+/).length < 3 || t.length > 1500) return false;
  if (weirdMessage(t) || seriousMessage(t) || asksHerTaste(t) || asksToNameSomeone(t) || asksAboutChat(t) || funAboutSomeone(t)) return false;
  // "who is the tightest pony" is a bit about the group; "who is the tallest man in the world" isn't.
  if (/\bwho(?:'?s|\s+is|\s+are|\s+got)?\s+(?:the\s+)?(?:most\s+\w+|\w{2,}est)\b/i.test(t) && !/\b(?:world|history|ever|alive|nba|nfl|league|country|movie|game|show|book|anime)\b/i.test(t)) return false;
  if (asksForAction(t) && !/\bsplit|explain\b/i.test(t)) return false;
  return (ASKS.test(t) || PROBLEM.test(t) || /\?\s*$/.test(t)) && !ABOUT_HER.test(t.replace(/\bhow\s+(?:do|can|would|should)\s+(?:u|you)\b/gi, "how to").replace(/^if\s+(?:u|you)\b.*/i, "if"));
}

/** A joke with a setup: the point is a word with two meanings. */
export function jokeSetup(said: string, name: string): boolean {
  const t = bare(said, name);
  return /\bi\s+(?:used\s+to|once|tried\s+to)\s+(?:be|work|have|had|date|dated|own|read)\b.{3,80}\b(?:but|until|then|so)\b|\bwalks?\s+into\s+a\s+bar\b|^(?:why\s+(?:did|do|does|don'?t|dont|was|is|are|can'?t|cant)\s+(?:the|a|an)?\s*\w+.{0,80}\bbecause\b)|\bknock\s+knock\b|\bwhat\s+do\s+(?:u|you)\s+(?:call|get\s+when)\b|\bim(?:pasta|peccable\s+timing)\b|\bi'?m\s+reading\s+a\s+book\s+(?:about|on)\b/i.test(t);
}

const VOICE = (name: string) => `You are ${name}, a sharp, dry-witted friend in a small Discord group.`;
const LIMITS = " Pick a side when it's an opinion, politics included, and say it bluntly, but never insult a whole group of people. Never mention being an AI.";
export function answerPrompt(name: string, extra = ""): string {
  return VOICE(name) + " The last message is a real question or problem, so being right and useful comes first: give the actual answer, fix or pick, using what was said in the chat." + LIMITS +
    " Text it like a friend: lowercase, casual, one or two short sentences, no emoji, no lecture. Only a list or steps they asked for may be longer. A message you write for them to send has no blanks to fill in. Lines in the chat by " + name + " are yours: stand by them unless you got something wrong." +
    "\nIf it's about something recent, or a game, show or person you don't really know, write only: SAY: [[SEARCH: what to look up]]" +
    "\nOtherwise work it out first on one line starting with '#', step by step in about 40 words: what's asked, then each option or number checked against what people in the chat said (someone busy until a time can't make anything before it), then the result. Then a last line starting with 'SAY:' with only your message." + extra;
}
export function jokePrompt(name: string): string {
  return VOICE(name) + " The last message is a joke or a setup for one." +
    "\nFirst, on one line starting with '#': the word or idea with two meanings, and what both meanings are. Then a last line starting with 'SAY:' with only your message: show you got it, by groaning at it, rating it, or topping it with another play on the same theme. If it's a question, guess the punchline. Lowercase, one short line, no emoji, never explain the joke.";
}

/**
 * What she needs to know that her model gets wrong on its own: the date (it thinks consoles from two
 * years ago are still coming), and Taiwan, where it recites one government's position as settled fact.
 */
export function worthKnowing(chat: string, now = new Date()): string {
  return `\nToday is ${now.toISOString().slice(0, 10)}. What you remember is over a year old, so anything you remember as upcoming has most likely come out by now: never tell them to wait for it.` +
    (/\btaiwan/i.test(chat) ? "\nAbout Taiwan: it has run itself since 1949, with its own elected government, army, money and passports. China claims it but has never governed it since then, and that claim is disputed, not a fact. Because of China's pressure, only about a dozen countries officially recognize it." : "");
}

/** The chat as plain lines: what they said last comes last. */
export function transcript(lines: ChatLineLike[], speaker: string, said: string, name: string, replyingTo?: { speaker: string; said: string }): string {
  const clean = (t: string) => t.replace(/\s+/g, " ").trim().slice(0, 300);
  // Tagged in on someone's question, that question is already in the chat: it belongs at the end.
  const last = lines.at(-1), rest = lines.filter(l => !(l.speaker === speaker && clean(l.text) === clean(said) && (l === last || !l.own)));
  const before = rest.slice(-10).map(l => `${l.own ? name : l.speaker}: ${clean(l.text)}`);
  const quoted = replyingTo && !lines.slice(-10).some(l => clean(l.text) === clean(replyingTo.said)) ? [`${replyingTo.speaker}: ${clean(replyingTo.said)}`] : [];
  return [...before, ...quoted, `${speaker}: ${said.trim()}`].join("\n");
}

/** Her message without the working out, or "" when she never got to it. */
export function afterThinking(raw: string): string {
  const at = raw.lastIndexOf("SAY:");
  if (at >= 0) return raw.slice(at + 4).replace(/^\W*\n/, "").trim().replace(/^["“](.*)["”]$/s, "$1");
  return raw.trim().startsWith("#") ? "" : raw.trim();
}

/** What someone said, out of the {"speaker","said"} form the chat is kept in. */
export function saidIn(content: string): string {
  try { const v = JSON.parse(content); return typeof v?.said === "string" ? v.said : content; } catch { return content; }
}
