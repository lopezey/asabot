/**
 * Her longer answers came out like an article. Counted over the group's own messages: never a dash,
 * a period at the end of only 6% of long ones, "cause" and "tho" over "because" and "though", hardly
 * ever a "however", and "you" (not "u") once a message gets long. Done here, so it's every time.
 */
const SWAPS: [RegExp, string][] = [
  [/\bin order to\b/gi, "to"], [/\bdue to the fact that\b/gi, "cause"], [/\b(?:due to|because of)\b/gi, "cause of"], [/\bbecause\b/gi, "cause"],
  [/(^|[.!?]\s+)(?:however|nevertheless|nonetheless),?\s+/gi, "$1but "], [/[,;]\s*(?:however|nevertheless|nonetheless),?\s+/gi, ", but "], [/\b(?:although|even though)\b/gi, "even tho"], [/\bthough\b/gi, "tho"],
  [/(^|[.!?]\s+)(?:therefore|thus|consequently|as a result),?\s+/gi, "$1so "], [/[,;]\s*(?:therefore|thus|consequently|as a result),?\s+/gi, ", so "], [/(^|[.!?]\s+)(?:additionally|furthermore|moreover),?\s+/gi, "$1also "],
  [/\bapproximately\b/gi, "around"], [/\bprimarily\b/gi, "mostly"], [/\bnumerous\b/gi, "a lot of"], [/\bindividuals\b/gi, "people"], [/\b(?:utiliz|utilis)(e[sd]?|ing)\b/gi, "us$1"],
  [/\bgoing to(?=\s+(?:be|get|have|need|want|take|make|do|see|lose|win|hit|die|end|go|cost|feel|look|work|keep|give|happen)\b)/gi, "gonna"], [/\bwant to\b/gi, "wanna"],
  [/\bdo not\b/gi, "don't"], [/\bdoes not\b/gi, "doesn't"], [/\bis not\b/gi, "isn't"], [/\bare not\b/gi, "aren't"], [/\bcannot\b/gi, "can't"], [/\bwill not\b/gi, "won't"]
];
/** Only words that never need a capital, so names and places keep theirs. */
const STARTS = /(^|[.!?]\s+)(It|The|No|Yes|Yeah|Nah|You|They|We|He|She|A|An|That|This|These|Those|There|If|So|But|And|Just|Use|Try|Get|Go|Put|Don|Because|When|What|Why|How|Your|Their|Its|In|On|At|For|To|Not|Most|Some|Both|Also|Or|Then)(?=['’\s,])/g;
/** Something they'll use somewhere else: a message to a boss, an essay, code. Those stay as written. */
export const WRITTEN_FOR = /\b(?:email|e-mail|letter|essay|paragraph|resume|cover\s+letter|caption|formal(?:ly)?|professional(?:ly)?|proofread|rewrite|translate|code|script|command)\b|\b(?:write|draft)\s+(?:me\s+|us\s+)?(?:an?|the|my|some)\b/i;

/** The same answer, typed the way the group types. Lists, code and quotes keep their form. */
export function likeTheGroup(text: string, said = ""): string {
  if (WRITTEN_FOR.test(said) || /```|https?:\/\//.test(text)) return text;
  return text.split("\n").map(line => {
    if (/^\s*(?:[-*•]|\d+[.)])\s/.test(line)) return line;
    // What's in quotes is someone's words or a title.
    return line.split(/("[^"]*"|“[^”]*”)/).map((part, i) => {
      if (i % 2) return part;
      let out = part.replace(/(\d)\s*[–—]\s*(\d)/g, "$1-$2").replace(/\s*[—–]\s*|\s+-\s+/g, ", ").replace(/\s*;\s*/g, ", ");
      for (const [re, to] of SWAPS) out = out.replace(re, to);
      out = out.replace(STARTS, (_, before: string, w: string) => before + w.toLowerCase());
      return out.replace(/,\s*,/g, ",").replace(/,\s*([.!?])/g, "$1");
    }).join("").replace(/(?<!\.|\b(?:etc|vs|jr|sr|dr|mr|st))\.\s*$/i, "").replace(/ {2,}/g, " ").trimEnd();
  }).join("\n");
}
