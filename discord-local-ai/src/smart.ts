/**
 * Real questions and jokes get their own short instructions. Under her full banter rules and style
 * examples her model forgets to be right ("i work til 9" -> "8 is fine"), and it needs one line of
 * working out before it speaks, which is never sent.
 */
import { asksAboutChat, asksForAction, asksHerTaste, asksToNameSomeone, funAboutSomeone, seriousMessage, weirdMessage } from "./policy.ts";
import { riddle } from "./puns.ts";

export interface ChatLineLike { speaker: string; text: string; own: boolean }

export const bare = (text: string, name: string) =>
  text.replace(/<@!?\d+>/g, " ").replace(/’/g, "'").replace(new RegExp(`^\\W*(?:(?:hey|yo|ok|so|bro|wait)\\W+)?@?${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b[\\s,:.!?]*`, "i"), "").replace(/\s+/g, " ").trim();

const ASKS = new RegExp([
  "^(?:best|good|meta)\\s+(?:build|items?|loadout|deck|team|comp|weapon|gun|class)\\s+(?:for|on|in|against|vs)\\b",
  "^(?:so\\s+|but\\s+|ok\\s+|and\\s+|wait\\s+)?(?:how|why|what|whats|what's|who|whos|who's|when(?=\\s+(?:is|are|do|does|did|was|were|will|should|can)\\b)|whens|where|wheres|which|is|are|does|do|did|can|could|should|would|will|am)\\b",
  "\\bhow\\s+(?:do|does|to|can|much|many|long|far|old|big)\\b", "\\b(?:what|which)\\s+(?:one|time|day)\\b", "\\b(?:should|am|can)\\s+i\\b", "\\bwhat\\s+(?:does|do|is|are|happens|if)\\b",
  "^if\\b.{4,120}\\b(?:what|whats|when|how|who|which|where)\\b", "\\bexplain\\b", "\\bback\\s+me\\s+up\\b", "\\bwho(?:'?s|\\s+is)\\s+right\\b", "\\bsettle\\s+(?:this|it|a)\\b", "\\bsplit\\s+\\$?\\d", "\\d\\s*(?:%|percent)\\s+(?:of\\s+\\$?\\d|tip\\b|off\\b)", "\\d\\s*[-+*/x]\\s*\\d", "\\bhelp\\s+me\\b", "\\b\\w+\\s+or\\s+\\w+(?:\\s\\w+){0,2}\\?"
].join("|"), "i");
/** "my pc keeps shutting off", "i put too much salt in my soup": wants a fix, not a bit. */
const PROBLEM = /\bmy\s+(?:\w+\s+){1,3}(?:keeps?|won'?t|wont|doesn'?t|doesnt|isn'?t|isnt|stopped|broke|crashe[sd]|is\s+(?:broken|stuck|frozen|leaking|lagging|overheating|not\s+\w+ing))\b|\bi\s+(?:put|added|used)\s+(?:way\s+)?too\s+(?:much|many)\b|\bi\s+(?:can'?t|cant)\s+(?:figure\s+out|get\s+(?:my|the|it|this)|connect|log\s*in|install)\b/i;
/** A problem at home, not news: nothing to look up. */
export const fixIt = (said: string, name: string) => PROBLEM.test(bare(said, name));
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

/** A joke with a setup nobody would write for real. */
export function jokeSetup(said: string, name: string): boolean {
  const t = bare(said, name);
  return /\bwalks?\s+into\s+a\s+bar\b|^why\s+(?:did|do|does|don'?t|dont|was|is|are|can'?t|cant)\s+.{3,80}\bbecause\b|\bknock\s+knock\b|\bwhat\s+do\s+(?:u|you)\s+(?:call\s+an?\b|get\s+when\s+(?:u|you)\s+cross\b)|\bim(?:pasta|peccable\s+timing)\b|\bwhy\s+(?:do\s+not|don'?t|dont|did|do|was)\s+(?:the\s+|a\s+)?(?:scientists?|skeletons?|chickens?|scarecrows?|bicycles?|golfers?|math\s+books?|tomato(?:es)?|cookies?|oysters?|eggs?|ghosts?|cows?)\s+(?!like|eat|need|drink|have\s+to)\w+/i.test(t);
}
/** Shaped like one ("i used to be a banker but i lost interest"), which real stories are too: ask before treating it as a joke. */
export function maybeJoke(said: string, name: string): boolean {
  const t = bare(said, name);
  if (t.length > 220 || t.split(" ").length < 6 || (seriousMessage(t) && !/\b(?:fired|job)\b/i.test(t)) || /\b(?:cheated|died|dead|passed\s+away|hospital|divorc\w*|miss\s+(?:him|her|them)|broke\s+up|actually|serious(?:ly)?|no\s+joke|for\s+real)\b/i.test(t)) return false;
  return /\bi\s+used\s+to\b|\bi\s+(?:just\s+)?(?:got|was)\s+fired\s+from\s+(?:the|a|an|my\s+job\s+at)\b|\bi\s+told\s+my\s+\w+\s+(?:she|he|they|to)\b|\bi'?m\s+(?:reading|writing)\s+a\s+book\b|\bi'?m\s+on\s+a\s+\w+\s+diet\b|\bdid\s+(?:u|you)\s+hear\s+about\s+the\b|\bmy\s+(?:dog|cat|wife|husband|girlfriend|boyfriend|doctor|therapist)\s+(?:ate|said|told|left|asked|keeps?|is\s+(?:mad|upset))\b.{12,}|\bso\s+much\s+in\s+common\b|\bi(?:'?d|\s+would)\s+tell\s+(?:u|you)\s+an?\b|\bi\s+(?:quit|lost)\s+my\s+job\s+(?:at|as)\b|^why\s+did\s+the\b/i.test(t);
}
/** Only a yes or no comes back, so examples can't be copied into a reply. Without them she takes a third of real stories for jokes. */
export const JOKE_CHECK = "Is the message a pun or a joke, or is someone just telling what happened in their life? It's only a joke when a word in it has a double meaning or there's a punchline. Write only YES (joke) or NO (just life).\n" + [
  "i used to be a banker but i lost interest -> YES", "i used to be a teacher but the pay was so bad i quit -> NO", "im on a seafood diet i see food and i eat it -> YES", "im on a keto diet and i feel like garbage -> NO",
  "my cat is mad at me because i changed his food -> NO", "my wife said i should embrace my mistakes so i hugged her -> YES", "my dog ate my homework -> NO", "im reading a book about anti gravity its impossible to put down -> YES",
  "im reading a book about stoicism and its helping -> NO", "i used to be good at chess now im awful -> NO"].join("\n");

const VOICE = (name: string) => `You are ${name}, a sharp, dry-witted friend in a small Discord group.`;
const LIMITS = " Pick a side when it's an opinion, politics included, and say it bluntly, but never insult a whole group of people. Never mention being an AI.";
/** Numbers, times, riddles and a plain yes or no: she gets those wrong without working them out first. The rest, picks and opinions too, she answers straight, in a third of the time. */
export function needsWorking(said: string): boolean {
  // "ps5" and "gta 6" aren't sums.
  const t = said.replace(/\b(?:ps|xbox|gta|cod|rtx|gtx|ryzen|iphone|windows|civ|fallout|persona|season|chapter|version|elden\s+ring|dark\s+souls|call\s+of\s+duty)[ -]?\d+[a-z]*\b|\bi[3579]\b|\b[45]0[5-9]0(?:\s*ti)?\b|\b4k\b/gi, " ");
  return /\d|\b(?:two|three|four|five|six|seven|eight|nine|ten|twenty|fifty|hundred|half|double|twice|percent|dozen|than|settle|split|left|fair)\b|^\W*if\b|\byes\s+or\s+no\b|\b(?:a|an|its\s+own|real)\s+(?:\w+\s+)?country\b|\bwho(?:'?s|\s+is|\s+was)\s+(?:right|wrong)\b|\bam\s+i\s+(?:right|wrong)\b|\bhow\s+(?:much|many|long|old|far|late|early)\b|\bwhen(?:'?s|\s+(?:is|are|do|does|did|should|can|will))\b|\bwhat\s+(?:time|day)\b/i.test(t);
}
/** work: she works it out on a hidden line first. lookUp: she may ask for a web search. */
export function answerPrompt(name: string, extra = "", work = true, lookUp = true): string {
  return VOICE(name) + " The last message is a real question or problem, so being right and useful comes first: give the actual answer, fix or pick, using what was said in the chat." + LIMITS +
    " Say it like you'd say it out loud to a friend: lowercase, everyday words instead of textbook ones, and let it sound like you have an opinion on it. Every fact, name and number still has to be exactly right, so leave out what you're not sure of. One or two sentences for something simple, up to four when it needs explaining, no emoji. Explain things like they've never heard of it and you're talking, not writing: only the two or three things that really matter, the rest left out. Only a list or steps they asked for may be longer. A message you write for them to send has no blanks to fill in. Asked what to eat, play, watch or do, name one or two specific things and nothing else. Lines in the chat by " + name + " are yours: stand by them unless you got something wrong." +
    (lookUp ? "\nIf it's about something recent, or a game, show or person you don't really know, write only: SAY: [[SEARCH: what to look up]]\nOtherwise " : "\nNow ") +
    (!work ? "write only your message." : "work it out first on one line starting with '#', step by step, in as few words as it takes, 30 at most: what's asked, then each option or number checked against what people in the chat said (someone busy until a time can't make anything before it), then the result. Then a last line starting with 'SAY:' with only your message.") + extra;
}
export function jokePrompt(name: string, said = ""): string {
  if (riddle(said)) return VOICE(name) + " The last message is a riddle or the setup of a joke. On one line starting with '#': the word in the punchline that means two things. Then a last line starting with 'SAY:' with only the punchline, lowercase, as short as it can be. If it turns out to be a real question, just answer it like a friend would.";
  return VOICE(name) + " The last message is a joke or a setup for one." +
    "\nFirst, on one line starting with '#': the word or idea with two meanings, and what both meanings are. Then a last line starting with 'SAY:' with only your message: show you got it, by groaning at it, rating it, or topping it with another play on the same theme. If it's a question, guess the punchline. Lowercase, one short line, no emoji, never explain the joke. If it turns out to be a real question or something that really happened, just answer that like a friend would.";
}

/**
 * What she needs to know that her model gets wrong on its own: the date (it thinks consoles from two
 * years ago are still coming), and Taiwan, where it recites one government's position as settled fact.
 */
export function worthKnowing(chat: string, now = new Date()): string {
  return `\nToday is ${now.toISOString().slice(0, 10)}. What you remember is over a year old, so anything you remember as upcoming has most likely come out by now: never tell them to wait for it.` +
    (/\btaiwan/i.test(chat) ? "\nAbout Taiwan: it has run itself since 1949, with its own elected government, army, money and passports. China claims it but has never governed it since then, and that claim is disputed, not a fact. Because of China's pressure, only about a dozen countries officially recognize it. So it runs itself like a country, and whether it's called one is what's disputed: never say it's a part or a province of China, or that it simply isn't a country." : "");
}

const HER = "sister|sis|mom|mum|mama|mother|gf|girlfriend|wife|ex\\s*(?:gf|girlfriend|wife)|daughter|aunt|tia|grandma|abuela|niece|girl", HIM = "brother|dad|father|bf|boyfriend|husband|ex\\s*(?:bf|boyfriend|husband)|son|uncle|tio|grandpa|abuelo|nephew";
/**
 * "my sister crashed the car", and then someone else asks "what should he say to her": her model
 * told the one asking "you're alive, that's what matters". Says who is who, when the chat makes it plain.
 */
export function whoIsWho(lines: ChatLineLike[], speaker: string, said: string): string {
  if (!/\b(?:he|she|him|her|his|they|them|their)\b/i.test(said) || /\bmy\b/i.test(said)) return "";
  for (const l of lines.slice(-6).reverse()) {
    if (l.own || l.speaker === speaker || !/\b(?:i|i'?m|my|me|we|our)\b/i.test(l.text.replace(/’/g, "'"))) continue;
    const rel = (kind: string) => l.text.match(new RegExp(`\\bmy\\s+(?:\\w+\\s+)?(${kind})\\b`, "i"))?.[1]?.toLowerCase();
    const her = rel(HER), him = rel(HIM), is: string[] = [];
    if (/\b(?:she|her)\b/i.test(said)) is.push(`"she" and "her" mean ${l.speaker}${her ? `'s ${her}` : ""}`);
    if (/\b(?:he|him|his)\b/i.test(said)) is.push(`"he" and "him" mean ${l.speaker}${him && !her ? `'s ${him}` : ""}`);
    if (!is.length) is.push(`"they" and "them" mean ${l.speaker}${her || him ? ` or ${l.speaker}'s ${her || him}` : ""}`);
    return `\nIt's ${l.speaker} who said "${l.text.replace(/\s+/g, " ").slice(0, 160)}", not ${speaker}. ${speaker} is only asking about it: ${is.join(", and ")}. Nothing happened to ${speaker}, so write about ${l.speaker} as someone else, never as "you".`;
  }
  return "";
}

/** "what should i say to her": what she suggested was sometimes a joke at someone having a bad day ("you're lucky it wasn't worse"). */
export function wordsForSomeone(said: string): string {
  return /\bwhat\s+(?:\w+\s+)?(?:should|do|can|could|to)\s+(?:(?:i|he|she|we|they|u|you)\s+)?(?:say|tell|text|write|reply|respond)\b/i.test(said)
    ? "\nThe words you suggest are for someone who's having a hard time or is upset: make them warm and about how that person feels, never a joke at them or that it could've been worse." : "";
}

/** "what should i eat": any good pick will do, and at her usual setting for questions it was sushi every time. */
export const justPicking = (said: string) => /\bwhat\s+(?:\w+\s+)?(?:should|do|can|could|to)\s+(?:(?:i|we|u|you)\s+)?(?:eat|cook|order|play|watch|listen\s+to|read|do\s+(?:tonight|today|rn|this\s+weekend))\b/i.test(said) && !/\bif\b|\bcant?\b|\ballerg/i.test(said);

const FOOD = ["fried", "a sandwich or something in bread", "breakfast food, whatever time it is", "noodles", "spicy", "cheesy and bad for them", "soup or a stew", "grilled meat", "rice with something on it", "cheap and lazy to make", "tacos or anything in a tortilla", "potatoes in some form", "sweet instead of a real meal", "chicken in some form"];
/** They said something about it already: what they have, don't eat or feel like. */
const THEIR_FOOD = /\b(?:vegan|vegetarian|veggie|pescatarian|halal|kosher|keto|diet|healthy|calories|protein|meat|gluten|dairy|lactose|diabetic|sick|kids?|hate|craving|feel(?:ing)?\s+like|want|with|only|(?:i|we)(?:['’]?ve)?\s+(?:have|got|only)|(?:don['’]?t|dont|can['’]?t|cant)\s+(?:eat|have|like|do))\b/i;
/** Which way to go this time, for "what should i eat". She doesn't know what's near them, and made places up. */
export function pickNote(said: string, random = Math.random()): string {
  return justPicking(said) && /\b(?:eat|cook|order)\b/i.test(said) && !THEIR_FOOD.test(said) ? `\nThis time go for something along these lines, unless they said what they want: ${FOOD[Math.min(FOOD.length - 1, Math.floor(random * FOOD.length))]}. Name the dish, never a restaurant or a street: you don't know what's near them.` : "";
}

/** The chat as plain lines: what they said last comes last. */
export function transcript(lines: ChatLineLike[], speaker: string, said: string, name: string, replyingTo?: { speaker: string; said: string }): string {
  const clean = (t: string) => t.replace(/\s+/g, " ").trim().slice(0, 300);
  // Tagged in on someone's question, that question is already in the chat: it belongs at the end.
  const last = lines.at(-1), rest = lines.filter(l => !(l.speaker === speaker && clean(l.text) === clean(said) && (l === last || !l.own)));
  const before = rest.slice(-10).map(l => `${l.own ? name : l.speaker}: ${clean(l.text)}`);
  const quoted = replyingTo && !lines.slice(-10).some(l => clean(l.text) === clean(replyingTo.said)) ? [`${replyingTo.speaker}: ${clean(replyingTo.said)}`] : [];
  const earlier = [...before, ...quoted];
  // On its own the message goes without their name: "Dizzy: what should i eat" got food for feeling dizzy.
  // Without the split she sometimes answered a question from earlier in the chat again.
  return (earlier.length ? `Earlier in the chat:\n${earlier.join("\n")}\n\nThe last message, the one to answer:\n${speaker}: ` : "a friend in the chat: ") + said.trim();
}

/** What of it is for them, while she's still writing: "" as long as she's working it out. */
export function outLoud(soFar: string): string {
  const at = soFar.lastIndexOf("SAY:");
  return at >= 0 ? soFar.slice(at + 4).trimStart() : /^\s*#/.test(soFar) ? "" : soFar.trimStart();
}

/** Her message without the working out, or "" when she never got to it. */
export function afterThinking(raw: string): string {
  const at = raw.lastIndexOf("SAY:");
  if (at >= 0) return raw.slice(at + 4).replace(/^\W*\n/, "").trim().replace(/^["“](.*)["”]$/s, "$1");
  return raw.trim().startsWith("#") ? "" : raw.trim();
}

