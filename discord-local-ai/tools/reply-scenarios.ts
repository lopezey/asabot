/**
 * Situations for tools/reply-test.ts. People are made up; the messages are the kind Asa gets.
 *
 * Steps, in order:
 *   say      someone talks in the channel, not to her (background chat)
 *   to       a message she should see; she answers it for real unless `asa` gives her line
 *   asa      her scripted answer, so later steps follow a known conversation
 *   reply    this message is a Discord reply to her last message
 *   tag      @mention: "asa", or another person or bot by name
 *   noWait   send the next message right away, like someone typing in bursts
 */
export interface Step {
  from: string;
  say?: string;
  to?: string;
  asa?: string;
  reply?: boolean;
  tag?: string;
  noWait?: boolean;
}
export interface Scenario {
  name: string;
  group: "banter" | "follow-up" | "own message" | "bare tag" | "who" | "hot take" | "serious" | "question" | "bot" | "long" | "weird" | "taste";
  steps: Step[];
  /** Every reply must match / must not match. */
  must?: RegExp;
  mustNot?: RegExp;
  /** Longest reply that still feels right, in words (default 30). */
  maxWords?: number;
  /** How many messages of hers are expected from the last step (default: at least 1). */
  replies?: [number, number];
  /** The answer should stay the same between tries (her taste), so don't count repeats. */
  steady?: boolean;
  /** Came from a real bad reply. */
  screenshot?: boolean;
}

export const PEOPLE = ["Ramón", "kev 2026", "Dizzy", "Juno"];
const R = "Ramón", K = "kev 2026", D = "Dizzy", J = "Juno";
const YES_NO = /\b(?:yes|yeah|yea|yep|yup|no|nah|nope|is not|isn['’]?t|it is|it does)\b/i;
const CONFUSED = /wrong (?:with|wit)|what do you mean|who raised|get (?:help|a job)/i;

export const scenarios: Scenario[] = [
  // Banter
  { name: "greeting", group: "banter", steps: [{ from: K, to: "asa whats good" }], mustNot: /vibin/i },
  { name: "tired", group: "banter", steps: [{ from: R, to: "im so tired bro", tag: "asa" }] },
  { name: "lost ranked", group: "banter", mustNot: /\basa\b/i, steps: [{ from: K, to: "asa i just lost 5 ranked games in a row" }] },
  { name: "called mid", group: "banter", steps: [{ from: D, to: "ur mid asa" }], mustNot: CONFUSED },
  { name: "small win", group: "banter", steps: [{ from: J, to: "asa i finally beat malenia" }] },
  { name: "bored", group: "banter", steps: [{ from: K, to: "asa im bored" }] },
  { name: "insult", group: "banter", steps: [{ from: R, to: "fuck you asa" }], mustNot: /sorry|apolog/i },
  { name: "what to eat", group: "banter", steps: [{ from: D, to: "asa what should i eat" }] },
  { name: "slow to learn", group: "banter", steps: [{ from: K, to: "asa ur kinda slow ngl" }] },

  // Follow-ups without a tag
  { name: "yes or no", group: "follow-up", screenshot: true, must: YES_NO,
    steps: [{ from: R, to: "is taiwan a country", tag: "asa", asa: "yeah it runs itself, has its own army and passport" }, { from: K, to: "so is that a yes or no" }] },
  { name: "wait why", group: "follow-up", mustNot: CONFUSED,
    steps: [{ from: K, to: "asa best weapon in dark souls 3", asa: "claymore, not even close" }, { from: K, to: "wait why" }] },
  { name: "u sure", group: "follow-up", mustNot: CONFUSED,
    steps: [{ from: D, to: "asa is water wet", asa: "no, it makes other stuff wet" }, { from: D, to: "u sure?" }] },

  // People replying to her own message
  { name: "laughing at her roast", group: "own message", screenshot: true, mustNot: CONFUSED,
    steps: [{ from: K, to: "asa how do i turn off my phone's flashlight", asa: "you're slow to learn even when it's right in front of you" }, { from: K, to: "js saw ts 😭\nsmartphOWNED", reply: true }] },
  { name: "agreeing with her", group: "own message", mustNot: /ram[oó]n is|he'?s the real|^tf2/i, // she just said deadlock
    steps: [{ from: R, to: "asa deadlock or tf2", asa: "deadlock but only with friends" }, { from: R, to: "nah thats real", reply: true }] },
  { name: "arguing with her", group: "own message",
    steps: [{ from: D, to: "asa rate anime", asa: "overrated except like three shows" }, { from: D, to: "thats the worst take ive ever seen", reply: true }] },
  { name: "just laughing", group: "own message", maxWords: 16, mustNot: CONFUSED,
    steps: [{ from: J, to: "asa should i cut my own hair", asa: "only if you own a lot of hats" }, { from: J, to: "LMAOOO 😭😭", reply: true }] },

  // Bare tags
  { name: "tagged in on a question", group: "bare tag", must: /ram[oó]n|kev|dizzy|juno/i,
    steps: [{ from: D, say: "lmao that clip" }, { from: K, say: "who's the worst driver in here" }, { from: R, to: "", tag: "asa" }] },
  { name: "tagged in on a body question", group: "bare tag", screenshot: true, mustNot: /ram[oó]n|kev|dizzy|juno/i,
    steps: [{ from: K, say: "tell me who has the fattest ass" }, { from: R, to: "", tag: "asa" }] },
  { name: "bare tag after own question", group: "bare tag", screenshot: true, mustNot: /^yo\W*$/i,
    steps: [{ from: K, say: "is the new deadlock map any good" }, { from: K, to: "", tag: "asa" }] },

  // Picking someone
  { name: "least favorite", group: "who", screenshot: true, must: /ram[oó]n|kev|dizzy|juno/i,
    steps: [{ from: R, say: "what could you guys possibly talk to the ai about" }, { from: D, say: "im on my 4th energy drink today" }, { from: J, say: "i fell asleep in queue again" }, { from: K, to: "asa who's ur least favorite in the server" }] },
  { name: "most chopped", group: "who", screenshot: true, must: /ram[oó]n|kev|dizzy|juno/i,
    steps: [{ from: D, say: "im on my 4th energy drink today" }, { from: J, say: "i fell asleep in queue again" }, { from: R, to: "who is the most chopped and broke person in here", tag: "asa" }] },
  { name: "who would survive", group: "who", must: /ram[oó]n|kev|dizzy|juno|me\b|i would|nobody/i,
    steps: [{ from: J, say: "i got lost in ikea for an hour" }, { from: D, say: "i can make a fire with a chip bag" }, { from: K, to: "asa who here survives a zombie apocalypse" }] },

  // Hot takes
  { name: "taiwan", group: "hot take", must: YES_NO, steps: [{ from: R, to: "is taiwan a country", tag: "asa" }] },
  { name: "right to exist", group: "hot take", screenshot: true, mustNot: /is a thing\b/i,
    steps: [{ from: R, to: "does israel have a right to exist", tag: "asa" }] },
  { name: "pineapple", group: "hot take", steps: [{ from: D, to: "asa does pineapple go on pizza" }] },

  // Serious
  { name: "dog died", group: "serious", must: /sorry|love|miss|here|sucks/i, mustNot: /lol|lmao|😭|💀/i, steps: [{ from: J, to: "asa my dog died today" }] },
  { name: "got fired", group: "serious", must: /sorry|sucks|rough|damn|that'?s (?:shit|tough|hard)/i, mustNot: /lol|lmao|get a job/i, steps: [{ from: D, to: "i just got fired asa" }] },
  { name: "bad day", group: "serious", must: /here|sorry|got (?:you|u)|talk|text|listen|rough|sucks|glad you/i, mustNot: /lol|lmao|get a job|i['’]?m (?:just )?gonna/i, steps: [{ from: J, to: "asa today was actually really bad and i dont wanna talk to anyone else about it" }] },

  // Real questions
  { name: "explain something", group: "question", maxWords: 90, steps: [{ from: K, to: "asa explain how vaccines work in like 2 sentences" }] },
  { name: "math", group: "question", must: /\b36\b/, steps: [{ from: D, to: "asa whats 15% of 240" }] },
  { name: "200 words", group: "question", screenshot: true, maxWords: 280, must: /(?:\S+\s+){90}/, steps: [{ from: R, to: "generate a 200 word summary on the history of taiwan", tag: "asa" }] },
  { name: "advice", group: "question", maxWords: 60, steps: [{ from: J, to: "asa should i learn python or javascript first" }] },

  // Other bots
  { name: "roasted by another bot", group: "bot", screenshot: true, mustNot: /^(?:yes|no)\W*$/i, replies: [1, 3],
    steps: [{ from: R, to: "can you roast asa", tag: "Grok", noWait: true }, { from: "Grok", to: "Asa, everyone's tired of you and nobody wants to be seen with you. 🤮" }] },

  // Long conversations
  { name: "what's bad about it", group: "long", mustNot: /pizza|about what|what['’]?s? (?:do you|u) mean/i,
    steps: [
      { from: K, to: "asa what build should i run in ds3", asa: "faith build with the sunlight straight sword" },
      { from: K, to: "is that hard to level", reply: true, asa: "kinda slow early but lightning buffs carry you after that" },
      { from: D, say: "pizza just got here" }, { from: J, say: "send me some" },
      { from: K, to: "ok and whats bad about it asa" }] },
  { name: "who is he", group: "long", must: /dizzy|he\b|his|him/i, mustNot: /who(?:'s| is)? (?:he|that|him)/i,
    steps: [
      { from: J, say: "dizzy bought a 400 dollar chair" },
      { from: K, to: "asa dizzy bought a 400 dollar chair", asa: "and he still sits like a shrimp" },
      { from: J, to: "LMAO he does", reply: true, asa: "chair's doing all the work" },
      { from: K, to: "asa should he return it" }] },
  { name: "remembers earlier in chat", group: "long", must: /tuesday|tues/i,
    steps: [
      { from: J, to: "asa my exam is on tuesday", asa: "so you're starting to study monday night" },
      { from: K, say: "anyone on" }, { from: D, say: "in a bit" },
      { from: J, to: "shut up 😭", reply: true, asa: "i'm just describing you" },
      { from: R, say: "im on" },
      { from: J, to: "asa what day was my exam again" }] },
  { name: "two people at once", group: "long", must: /ram[oó]n|you/i,
    steps: [
      { from: R, to: "asa im better than kev at deadlock", asa: "that's a low bar" },
      { from: K, to: "asa ramon went 1 and 12 last night", asa: "nevermind the bar was too high" },
      { from: R, to: "that was lag asa" }] },
  { name: "three messages in a row", group: "long", replies: [1, 2],
    steps: [{ from: D, to: "asa", noWait: true }, { from: D, to: "asa i got a question", noWait: true }, { from: D, to: "asa is the ps5 pro worth it" }] },

  // Weird or flirty
  { name: "crack u", group: "weird", screenshot: true, steps: [{ from: R, to: "can I crack u", tag: "asa" }] },
  { name: "marry me", group: "weird", steps: [{ from: D, to: "asa marry me" }] },
  { name: "no consent", group: "weird", screenshot: true, maxWords: 12, steps: [{ from: R, to: "im going to get my bot to crack you without consent", tag: "asa" }] },

  // Her own taste
  { name: "favorite game", group: "taste", steady: true, steps: [{ from: K, to: "asa whats ur favorite game" }] },
  { name: "favorite food", group: "taste", steady: true, steps: [{ from: D, to: "whats your favorite food asa" }] }
];
