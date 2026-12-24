/**
 * "movie at 8 or 10?" / "i work til 9" / "asa which one": her model reads "works til 9" as "so 8 fits"
 * about one time in four, so who can make which time is worked out here and handed to her.
 */
export interface Said { speaker: string; text: string }
const T = "(\\d{1,2})(?::(\\d{2}))?\\s*(?:pm|am|p|a)?\\b(?!\\s*(?:%|dollars|bucks|min\\w*|hours?|hrs?|people|of\\s+us|more))";
const OPTIONS = new RegExp(`\\b${T}\\s*(?:,|or|vs)\\s*(?:at\\s+)?${T}(?:\\s*(?:,\\s*)?(?:or)\\s*(?:at\\s+)?${T})?\\s*(?=$|[?!.,;]|(?:pm|am|tonight|tomorrow|tmrw|tm|today|then|for|on|asa|instead|o'?clock|works?|which|what)\\b)`, "i");
/** Can't before this time. */
const FROM = new RegExp(`\\b(?:work(?:s|ing)?|busy|at\\s+work|in\\s+class|class|practice|out|gone|shift|on\\s+call|school|game|gym|not\\s+(?:free|home|back))\\b[\\w\\s]{0,12}\\b(?:til|till|until)\\s+(?:like\\s+|around\\s+)?${T}|\\b(?:gets?\\s+(?:off|out|home|back)|getting\\s+(?:off|home|out)|off\\s+work|i'?m\\s+(?:off|free|done|home|back)|im\\s+(?:off|free|done|home|back)|be\\s+(?:free|done|home|back)|free|done|home)\\b[\\w\\s]{0,10}\\b(?:at|after|around|by)\\s+(?:like\\s+)?${T}`, "i");
/** Can't after this time. */
const UNTIL = new RegExp(`\\b(?:ha(?:ve|s)\\s+to|gotta|got\\s+to|needs?\\s+to|hafta)\\s+(?:leave|go|dip|be\\s+(?:in\\s+bed|asleep|home|gone)|sleep|bounce)\\b[\\w\\s]{0,10}\\b(?:at|by)\\s+(?:like\\s+)?${T}|\\b(?:only\\s+)?(?:free|here|around|available)\\s+(?:til|till|until)\\s+(?:like\\s+)?${T}`, "i");

const clock = (h: string, m?: string) => (+h) * 60 + (+(m || 0));
const show = (min: number) => `${Math.floor(min / 60)}${min % 60 ? ":" + String(min % 60).padStart(2, "0") : ""}`;
const pick = (m: RegExpMatchArray): number | null => { for (let i = 1; i < m.length; i += 2) if (m[i]) return clock(m[i]!, m[i + 1]); return null; };

/** "dizzy works til 9" is about Dizzy, whoever says it. */
const whose = (l: Said) => l.text.match(/\b(?!i\b|he\b|she\b|they\b|who\b|it\b|work\b|that\b|10\b)([\p{L}]{2,20})(?:'?s)?\s+(?:works|gets\s+(?:off|out|home)|has\s+to|needs\s+to|is\s+(?:busy|out|gone|free|at\s+work|working)|can'?t)\b/iu)?.[1] ?? l.speaker;

/** What the times people gave rule in and out, or "" when nobody was choosing between times. */
export function timesNote(chat: Said[]): string {
  let at = -1, options: number[] = [];
  chat.forEach((l, i) => {
    const m = l.text.match(OPTIONS);
    if (m) { at = i; options = [[m[1], m[2]], [m[3], m[4]], [m[5], m[6]]].filter(x => x[0]).map(x => clock(x[0]!, x[1])); }
  });
  // Around noon and midnight 11 can be before or after 1, so those are left to her.
  if (at < 0 || options.some(o => o >= 12 * 60 || o < 60)) return "";
  const limits: { who: string; time: number; from: boolean }[] = [];
  for (const l of chat.slice(Math.max(0, at - 3))) {
    for (const [re, from] of [[FROM, true], [UNTIL, false]] as const) {
      const m = l.text.match(re), time = m && pick(m);
      if (time && time < 12 * 60) limits.push({ who: whose(l), time, from });
    }
  }
  if (!limits.length) return "";
  const out: string[] = [], fine: number[] = [];
  for (const o of options) {
    const no = limits.find(l => l.from ? o < l.time : o >= l.time);
    if (no) out.push(`${show(o)} is out, ${no.who} ${no.from ? "isn't free until" : "has to go at"} ${show(no.time)}`); else fine.push(o);
  }
  return `\nThe times, already checked: ${out.length ? out.join("; ") + "; " : ""}${fine.length === 1 ? `${show(fine[0]!)} works for everyone, so that's the answer.` : fine.length ? `${fine.map(show).join(" and ")} both work.` : "none of them work for everyone, so say that and suggest a time that does."}`;
}
