/**
 * What kind of moment a message is, for the ones her model keeps misreading: it asks "what game is
 * that" when someone brags, argues when it's corrected, and takes "wow great advice" as praise.
 * Each has a few ways to go, so she doesn't always go the same one.
 */
interface Cue { is: (said: string, hers: string) => boolean; means: string; ways: string[] }
const any = (re: RegExp) => (said: string) => re.test(said);
const GAME = "(?:diamond|plat(?:inum)?|gold|masters?|grandmaster|gm|champ(?:ion)?|immortal|radiant|ascendant|eternus|legend(?:ary)?|global|top\\s+\\d+|rank\\s+\\d+|level\\s+\\d+)";
const CUES: Cue[] = [
  { // "wow great advice i only lost 40 dollars"
    is: any(/\b(?:wow|great|nice|good|amazing|solid|brilliant|thanks\s+for\s+the)\s+(?:\w+\s+)?(?:advice|idea|tip|call|plan|suggestion|help)\b(?=.*\b(?:lost|lose|died|broke|broken|failed|fired|worse|only|now\s+i|cost|banned|burned|burnt|dumped|crashed)\b)/i),
    means: "They're being sarcastic: they did what you said and it went badly, exactly the way they describe.",
    ways: ["take zero responsibility", "say what they should have done differently", "act proud of the result anyway", "pretend that was the plan", "give a very unserious apology"]
  },
  { // corrected on a fact she just gave
    is: (said, hers) => !!hers && /^(?:(?:no|nah|nope|bro|um|erm|actually|wrong)[\s,]+)*(?:its|it's|that's|thats|(?:it|that|he|she|they)\s+(?:was|were|is))\s+(?:actually\s+)?(?!(?:cap|funny|true|real|crazy|wild|insane|fire|mid|trash|good|bad|not|so|too|a|the|my|ur|your|great|nice|ok|okay|fine|ass|fun|funny|boring|weird|hard|easy|over|done|late|early|hot|cold|just|like|kinda|pretty|really|about|because|cuz|for|in|on|at|\w+ing)\b)[\p{Lu}\p{Ll}\d][\p{L}\d' ]{2,30}$/iu.test(said.trim()) && hers.trim().split(/\s+/).length <= 6,
    means: "They're correcting the answer you just gave. If they're right, you got it wrong.",
    ways: ["own it in a few words", "own it and blame your memory", "own it like it physically hurts to say", "give them the point and nothing more"]
  },
  { // did it before she answered
    is: (said, hers) => !!hers && /^(?:(?:bro|well|lol|uh|um|yeah|ok)[\s,]+)*(?:too\s+late|already\s+did(?:\s+it)?|i\s+already\s+did(?:\s+it)?|(?:i\s+)?did\s+it\s+anyway?s?)\W*$/i.test(said.trim()),
    means: "They already went and did the thing you were just talking about, whatever you said.",
    ways: ["ask how it went", "say why they even asked then", "predict how this ends for them", "tell them what to do now that it's done"]
  },
  { // praise for her
    is: any(/\b(?:that|this|u|you|ur|you're|youre)\s+(?:was|is|are|were|r)?\s*(?:(?:actually|lowkey|kinda|really|so|pretty|low\s*key)\s+)*(?:funny|hilarious|smart|goated|the\s+goat|right|clever|based)\b(?!.*\b(?:not|isn'?t|never|joke\s+about|before|used\s+to|if|when|than)\b)/i),
    means: "They're complimenting you, maybe with a jab in it.",
    ways: ["take it like it was overdue", "act suspicious of the kindness", "accept it in under five words", "take the compliment and jab back at them", "be a little too pleased about it"]
  },
  { // "just hit diamond after 3 years"
    is: any(new RegExp(`\\b(?:just|finally|i)\\s+(?:finally\\s+)?(?:hit|got|reached|made\\s+it\\s+to|climbed\\s+to)\\s+(?:to\\s+)?${GAME}\\b(?!\\s+(?:for|from|chain|ring|coins?|card|bars?))|\\b(?:just|finally)\\s+(?:beat|passed|finished|won|got\\s+(?:the\\s+job|hired|promoted|a\\s+raise|my\\s+(?:license|degree)))\\b|\\bi\\s+(?:passed|got\\s+(?:the\\s+job|hired|promoted|a\\s+raise))\\b`, "i")),
    means: "They're proud of something they pulled off and want you to react to it.",
    ways: ["be impressed for real, in a few words", "congratulate them, then humble them with a detail they gave", "act like you never doubted them", "say what they have to do next to keep it", "make them enjoy it for one second before the next goal"]
  },
  { // "we lost but i dropped 40"
    is: any(/\b(?:i\s+)?(?:dropped|had|went)\s+(?:a\s+)?(?:\d{2,3}|\d+[-/]\d+)\b(?!\s*(?:dollars|bucks|pounds|lbs|kg|k\b|%))(?=.*\b(?:lost|fault|team|carried|loss)\b)|\b(?:lost|loss)\b.*\b(?:i\s+)?dropped\s+(?:a\s+)?\d{2,3}\b/i),
    means: "They mean a game: they got that many kills or points themselves and their team lost anyway, so they're blaming the team.",
    ways: ["agree the team was the problem", "point out that a loss is a loss", "ask what the rest of the team was doing", "say big numbers in a loss are still a loss, in your own words"]
  }
];
export function cueNote(said: string, hers = "", random = Math.random()): string {
  const t = said.replace(/’/g, "'");
  const cue = t.length <= 200 ? CUES.find(c => c.is(t, hers)) : undefined;
  return cue ? `\n${cue.means} For this reply: ${cue.ways[Math.min(cue.ways.length - 1, Math.floor(random * cue.ways.length))]}. One short line that couldn't be sent to any other message.` : "";
}
