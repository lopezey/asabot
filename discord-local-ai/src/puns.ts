/**
 * Her comebacks to puns. Her model can tell it's a pun but not write one back ("you're too seam-heavy"),
 * whatever it's told, so these are ready made. Each is about the joke, so it fits any pun on its topic.
 */
const TOPICS: [RegExp, string[]][] = [
  [/\b(?:bank\w*|money|cash|invest\w*|interest|loans?|accountant|taxes|cashier|dollars?)\b/i, ["i'd like to make a withdrawal from this conversation", "that joke's credit got declined", "zero interest in hearing another one", "somebody freeze this account"]],
  [/\b(?:bak(?:e|er|ery|ing)|bread|dough|flour|pastry|donuts?|pizza)\b/i, ["that one was half baked", "you're toast for that one", "put that joke back in the oven, it's not done", "flour you serious right now"]],
  [/\b(?:juice|orange|fruit|lemon\w*|apples?|bananas?|grapes?|berr(?:y|ies)|vegetables?|tomato\w*|corn)\b/i, ["squeezed that one a little too hard", "that joke's past its expiration date", "lemon tell you, that was rough", "that one's rotten, throw it out"]],
  [/\b(?:clocks?|watch(?:es)?|calendars?|time|hours?|days?\s+off)\b/i, ["that's a minute i'm not getting back", "your joke's time is up", "wait a second. no. still bad", "clock out, you're done for today"]],
  [/\b(?:beards?|facial\s+hair|hair\w*|barber|shav\w*|eyebrows?|mustache)\b/i, ["that was a close shave with getting blocked", "hair me out: never again", "cut it out", "i mustache you to stop"]],
  [/\b(?:gravity|physics|space|astronauts?|planets?|moon|stars?|atoms?|chemi\w+|science|scientists?)\b/i, ["comedy just hit a new low, and gravity had nothing to do with it", "no reaction from me", "that joke has no mass appeal", "launch that one into space and leave it there"]],
  [/\b(?:danc\w*|hokey\s+pokey|music\w*|piano|guitar|drum\w*|band|sing\w*|songs?)\b/i, ["that one fell flat", "off key and off my friends list", "wrap it up, the band's leaving", "that didn't even deserve a drum hit"]],
  [/\b(?:fish\w*|seafood|sea|ocean|sharks?|boats?|sail\w*|shrimp|crabs?)\b/i, ["throw that one back, it's too small", "that joke smells fishy and a little old", "i'm not taking the bait", "that one can sleep with the fishes"]],
  [/\b(?:dogs?|pupp(?:y|ies)|cats?|kittens?|vet)\b/i, ["bad. no treat", "that was ruff", "somebody put you back on the leash", "go lie down"]],
  [/\b(?:cows?|farm\w*|chickens?|eggs?|horses?|sheep|goats?|flamingos?|birds?|ducks?|bears?)\b/i, ["that joke laid an egg", "you herd me, no more", "that one doesn't have a leg to stand on", "put that joke out to pasture"]],
  [/\b(?:doctors?|arms?|legs?|broke\s+my|bones?|skeletons?|dentists?|teeth|tooth|surgeon|hospital)\b/i, ["that joke needs a doctor", "that hurt more than the injury", "i don't have the patients for this", "get that sense of humor x-rayed"]],
  [/\b(?:computers?|keyboards?|wifi|program\w*|coding|coder|servers?|robots?|electric\w*|batter(?:y|ies)|light\s*bulbs?)\b/i, ["that joke needs a patch", "have you tried turning your sense of humor off and leaving it off", "error 404, funny not found", "ctrl z that immediately"]],
  [/\b(?:math\w*|numbers?|lines|geometry|triangles?|circles?|teacher|school|scrabble|books?|library|librarian|letters)\b/i, ["that joke doesn't add up", "see me after class", "i've read better on a cereal box", "f, and i'm calling your parents"]],
  [/\b(?:shoes?|clothes|pants|shirts?|tailor|sew\w*|fabric|laundry)\b/i, ["that joke's got a hole in it", "hang it up", "that one came apart at the seams", "that joke doesn't suit you"]],
  [/\b(?:cars?|bikes?|bicycles?|bus|mechanic|driv\w*|tires?|garage|truck)\b/i, ["pull over, you're done", "that joke ran out of gas", "that one's a wreck, call a tow truck", "hit the brakes on the puns"]],
  [/\b(?:coffee|tea|bars?|beers?|wine|drunk|drinks?)\b/i, ["i'm cutting you off", "last call for you and your puns", "that joke needs a drink. or i do", "somebody take their keys and their puns"]]
];
const ANY = ["get out", "jail. straight to jail", "i'm telling everyone you said that", "how long were you sitting on that one", "ok who let them have a mic", "you typed that and still hit send",
  "i hate that i laughed", "that's your one for the year, use it wisely", "delete that before someone sees it", "i felt my brain leave", "your dad called, he wants his joke back",
  "4 out of 10, and that's me being nice", "i need everyone to pretend that didn't happen", "that was so bad i respect it", "do you practice these in the mirror", "boo. actually, boo again",
  "and you said that with your whole chest", "i'm walking away now", "that one physically hurt", "not even a pity laugh. ok, one"];
const key = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** "what do you call a bear with no teeth": they want the punchline, not a reaction. */
export function riddle(said: string): boolean {
  return /\b(?:what\s+do\s+(?:u|you)\s+(?:call|get)|why\s+(?:did|do|does|don'?t|dont|was|were|are|is|can'?t|cant|won'?t)|what'?s\s+the\s+difference\s+between|how\s+(?:do|does|did|many))\b/i.test(said) && !/\bbecause\b|[?]\s*\w+/i.test(said);
}
/** A comeback she hasn't used lately, half the time on the pun's own topic. "" when they're still waiting for a punchline or their turn. */
export function comeback(said: string, recent: string[], random: () => number = Math.random): string {
  if (riddle(said) || /\bknock\s+knock\b|\bwho'?s\s+there\b/i.test(said) || (/\bwalks?\s+into\s+a\s+bar\b/i.test(said) && said.trim().split(/\s+/).length < 9)) return "";
  const used = recent.map(key), fresh = (lines: string[]) => lines.filter(l => !used.some(u => u.includes(key(l))));
  const own = fresh(TOPICS.find(([re]) => re.test(said))?.[1] || []), any = fresh(ANY);
  const from = own.length && (random() < 0.6 || !any.length) ? own : any.length ? any : ANY;
  return from[Math.min(from.length - 1, Math.floor(random() * from.length))]!;
}
