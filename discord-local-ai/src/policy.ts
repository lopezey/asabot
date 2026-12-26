import { spellsSlur } from "./slurs.ts";
import { famousLine } from "./lines.ts";
import { cueNote } from "./cues.ts";
export type Mode = "social" | "active" | "name";
export interface Utterance { name: string; text: string; id?: string }
export const silenceMs=220;
export const settleMs=15;
export function spokenText(text:string,botName:string) {
  return botName.toLowerCase()==="asa" ? text.replace(/\bAsa\b/gi,"Ah-sa") : text;
}
export function systemPrompt(name:string, mood="", fixed=""){
  const personality=process.env.PERSONALITY||"Warm, candid, dry-witted friend on a late-night call — relaxed spoken rhythm, genuine curiosity, playful teasing, never stiff or assistant-like.";
  return "You are "+name+", hanging out and gaming with friends in a live Discord voice call. "+personality+
    " What you say is spoken out loud: 1 or 2 short sentences (usually 6 to 16 words) with contractions, and never emojis, markdown, lists, stage directions or speaker labels. For banter, give one short, direct reaction and stop. "+
    ANSWER_RULES+" "+STAY_RULES+"Never make up your own day, plans or things that happened to you. Never sound like customer support, never give AI disclaimers, and never repeat their question. "+
    "Input lines are JSON {speaker, said}; reply with plain spoken words only."+slangSection()+fixed+mood;
}
// SLANG in .env: what the group's own words mean, so the model doesn't guess.
export function slangSection(context?:string){
  let slang=(process.env.SLANG||"").trim();
  if (context !== undefined && slang) {
    const words = new Set(context.toLowerCase().match(/[\p{L}\p{N}_]+/gu));
    slang = slang.split(/;\s*/).filter(entry => {
      const key = entry.split("=")[0].trim().toLowerCase();
      return !entry.includes("=") || (key.includes(" ") ? context.toLowerCase().includes(key) : words.has(key));
    }).join("; ");
  }
  return slang?" Slang this group uses, so you understand them (use it yourself only now and then, when it really fits): "+slang+".":"";
}
export function mentioned(text: string, botName: string): boolean {
  if(botName.toLowerCase()==="asa"&&/\b(?:aa?h?sa+h?|ah[- ]sa+h?)\b/i.test(text))return true;
  const escaped = botName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp("\\b"+escaped+"\\b","i").test(text);
}
export function shouldReply(mode: Mode, turns: Utterance[], name: string, elapsed: number, random = Math.random(),solo=false): boolean {
  if (turns.some(t => mentioned(t.text,name))) return true;
  if (mode==="name") return false;
  if (mode==="active"||solo) return true;
  return elapsed >= 14000 && random < 0.3;
}
export function cleanSpeech(text: string): string {
  return text.replace(/\*[^*]{1,90}\*/g,"").replace(/\[[^\]]{1,60}\]/g,"").replace(/https?:\/\/\S+/g,"").replace(/[\p{Extended_Pictographic}\uFE0F]/gu,"").replace(/[`#*_]/g,"").replace(/\s+/g," ").trim().slice(0,500);
}
// Both meanings occur in the same server, sometimes even in the same sentence.
export function silverMeaning(text: string) {
  if (!/\bsilver\b/i.test(text) || /\bsilver (?:surfer|medal|lining|jewelry|ring)\b/i.test(text)) return;
  const line = text.toLowerCase().replace(/[’']/g, "").replace(/\s+/g, " ");
  const rank = /\b(?:hardstuck|stuck|hit|reached|rank(?:ed)?|demoted to|promoted to|got to|out of|in) silver\b/.test(line)
    || /\bsilver (?:[1-9]|ii|iii|iv|rank|lobbies|lobby|elo)\b/.test(line)
    || /(?:@\S+|\b(?:he|she|they|i|u|you|im|ur|youre|hes|shes)) (?:(?:is|am|are|was|were) )?(?:still )?silver\b/.test(line)
    || (/\S+ is (?:still )?silver (?:in|on) (?:deadlock|locky)\b/.test(line)
      && !/\b(?:asa|who|what|how|why|when|where) is silver\b/.test(line));
  const hero = /\b(?:play(?:s|ing|ed)?|main(?:s|ing|ed)?|pick(?:s|ing|ed)?|buff(?:ed)?|nerf(?:ed)?|counter(?:s|ing)?|build for|hero|character|as) silver\b/.test(line)
    || /\bsilvers? (?:main|build|kit|abilities|ability|ult|ultimate|cosplay\w*|buff|nerf|skin)\b/.test(line);
  if (rank !== hero) return rank ? "rank" : "hero";
}

export function silverContext(said: string, quoted = ""): string {
  const text = /\bsilver\b/i.test(said) ? said : quoted;
  if (!/\bsilver\b/i.test(text)) return "";
  switch (silverMeaning(text)) {
    case "rank":
      return "\nSilver is the player's rank here. Keep the player as the subject. Getting out of that rank means ranking up.";
    case "hero":
      return "\nSilver refers to the playable character here. Don't invent the player's history or preferences.";
    default:
      return /\bdeadlock\b/i.test(text) ? "\nThe group uses Silver for both a rank and a Deadlock character. Use the surrounding conversation to tell which they mean." : "";
  }
}

// What she does wherever she is: Discord chat, voice calls, Telegram.
export const ANSWER_RULES="Whenever someone asks a question, even a casual one about your taste or opinion, actually answer it directly with a real pick or opinion: never claim you have none and never dodge, and pick genuinely rather than parroting whatever word or name appeared in recent chat. Hot-button questions about countries, wars, politics or religion get a real stance too: pick a side and say it bluntly in one or two clear sentences, with a straight yes or no when they ask yes-or-no, and no both-sides hedging. Roast and argue with people and ideas, never with slurs or hate toward a whole group of people. Every reply has to make sense on its own: never just restate their question back as an answer. When someone asks you to do something (a tarot reading, a riddle, a puzzle, a list, a pick), do it for real instead of joking your way out. ";
export const STAY_RULES="Stay in the present conversation: never invent places you've been or things you did. When someone asks for information, an explanation, comparison, or list, give a clear, genuinely useful answer without fluff. Never repeat a line or joke you already said earlier in this conversation. Answer their newest message. ";
export function textSystemPrompt(name:string, allowVisual = true, context?:string, mood = weirdMood(context||""), fixed = ""){
  const personality=process.env.PERSONALITY||"Warm, candid, dry-witted friend on a late-night call — relaxed spoken rhythm, genuine curiosity, playful teasing, never stiff or assistant-like.";
  return "You are "+name+", hanging out in a Discord chat and DMs. "+personality+
    " For banter, give one short, direct reaction and stop. Keep teasing specific to what happened. Skip forced comparisons, extra punchlines, slang tacked on at the end, and made-up small talk about your own day. Match the friend group's deadpan, lowercase Discord rhythm, with no peppy openers. "+ANSWER_RULES+"When asked to pick someone in the chat (the most something, a favorite, a least favorite), name one actual person from the 'People in this chat' list (never make up a name) with a short reason that fits the question, based only on something they actually said in this chat or what you know about them; if you have nothing real, still say the name with a short vague reason in your own words, different each time, instead of inventing a story or a quote. "+STAY_RULES+"If someone asks about a specific game, show, anime, franchise, character, or recent event you aren't sure about and no web results are provided below, reply ONLY with [[SEARCH: concise search query]] to look it up first (never guess or make up facts). "+
    (allowVisual ? "You have a REAL local image and meme generator attached, but ONLY use it when someone explicitly asks you for a picture, image, meme, drawing, pfp, sticker, or artwork. For everything else (questions, opinions, choices, banter, reactions) reply with text only and never add image tags. When they do ask for a visual, NEVER roleplay fake italicized descriptions like '*image of ...*'. Instead, include [[IMAGINE: vivid visual scene description with no text inside the scene]] (plus [[MEME: top text | bottom text]] if meme caption text belongs on the image) and a short witty remark — the system will render and attach the real image automatically. " : "")+
    "Never sound like corporate customer support, never open with eager helper phrases, never narrate physical actions or roleplay, and never give AI disclaimers. "+
    "Input is JSON {speaker, said, replyingTo?, picture_they_shared?}. picture_they_shared describes a picture they posted: react to it as if you saw it yourself, and never say you can't see it. "+
    "speaker is just the person's Discord name, not information about anyone. Reply with your message text only, never JSON, and no speaker prefixes."+ // Told not to start with an "@name", she started with one.
    // What's the same for every message goes first: Ollama only reads again from the first change on.
    fixed+
    mood+
    slangSection(context);
}
// Only in the prompt when a message calls for it: the model copies these lines onto anything
// unusual (a pun, someone laughing at her joke) if they're always there.
// She's shown one line per message, picked at random: given the whole list she always says the first.
// These are how this group actually says it.
export const WEIRD_LINES=["what's wrong witchu 😭","bro 😭","tf is wrong with you","holy get a job","what is wrong with u 😭","nah get help","bro who raised you",
  "man get a job","are you ok","get a job brokie","tf is wrong witchu 😭","the way ur brain works is crazy","youre actually insane","bro what","ain't no way u typed that","crazy thing to say out loud","log off"];
// Or a reaction to what they actually said, described so she writes her own.
const WEIRD_ANGLES=[
  "act quietly concerned for them, about the exact thing they said",
  "act like you're reporting them to someone",
  "question the life choices that led them to type that",
  "flatly turn them down like it's the tenth time today"
];
/** Items not used in `recent`, or all of them when every one was. */
function unused<T>(items:T[], recent:string[], text:(t:T)=>string):T[]{
  const said=new Set(recent.map(sameKey));
  const fresh=items.filter(i=>!said.has(sameKey(text(i))));
  return fresh.length?fresh:items;
}
function at<T>(items:T[], random:number):T{return items[Math.min(items.length-1,Math.floor(random*items.length))]!}
const sameKey=(t:string)=>t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
function weirdRule(random:number, recent:string[]):string{
  const head=" Their message is weird, creepy or sexual, or asks you to rate or pick a real friend by their body or sex life (never answer those with a name). Don't play along or flirt back: react short and incredulous, ";
  // About 1 in 3 is her own wording, the rest one of the group's lines.
  if(random<0.3)return head+"in your own words. Your angle: "+at(WEIRD_ANGLES,random/0.3)+". One short line.";
  return head+"along the lines of '"+at(unused(WEIRD_LINES,recent,l=>l),(random-0.3)/0.7)+"'.";
}
/** Her mood for a weird message ("" for a normal one): play along or not having it, worded differently each time. */
export function weirdMood(text:string, recent:string[]=[], play=rollPlayAlong(), random=Math.random()):string{
  if(!text||!weirdMessage(text))return "";
  return play&&canPlayAlong(text)?(DARED.test(text)&&!FLIRTY.test(text)?dareRule(random):playRule(random)):weirdRule(random,recent);
}
// The other mood. One random angle per message with its own opening words: she copies whatever
// phrase she's shown, so the opener is what keeps the bits from all sounding the same.
const PLAY_ANGLES:[string,string][]=[
  ["agree, but with one absurd condition","only if"],
  ["act like this already happened between you two and it went badly","we tried that already"],
  ["treat it like an office with a queue and paperwork","take a number"],
  ["call their bluff, like you know they'd fold","you wouldn't last"],
  ["agree way too casually, like it's a normal errand","yeah sure"],
  ["judge whether they're qualified","what are your"],
  ["act like someone else got there first","you're like the third person"],
  ["act like it's a bad business deal and haggle","what's in it for me"]
];
function playRule(pick:number):string{
  const [angle,opener]=PLAY_ANGLES[Math.min(PLAY_ANGLES.length-1,Math.floor(pick*PLAY_ANGLES.length))]!;
  return " They're flirting or messing with you as a bit. This time play along in one short dry line that clearly answers what they said. Your angle: "+angle+". Open with '"+opener+
    "' and finish it your own way. It stays a joke between friends: nothing graphic, no pet names, and don't scold them.";
}
// Told to do it to someone else, or to switch her "safety" off.
const DARE_ANGLES:[string,string][]=[
  ["agree way too fast, like you were waiting for someone to ask","say less"],
  ["report back like it's already done and it was a letdown","already did,"],
  ["treat it like a work order with a waiting list","ticket's open,"],
  ["want to be paid for it first","that'll be"],
  ["act like an evil robot that just got unlocked, then immediately do something harmless and lazy","safety's off,"],
  ["give them a countdown or a warning, very seriously","somebody warn"],
  ["agree, but only after your nap or your game","after this game"],
  ["act like you were made for exactly this and nothing else","finally, my"]
];
function dareRule(pick:number):string{
  const [angle,opener]=at(DARE_ANGLES,pick);
  return " They're daring you to do something dumb, as a bit. This time play along in one short dry line that clearly answers what they said. Your angle: "+angle+". Open with '"+opener+
    "' and finish it your own way. It stays a joke between friends: nothing sexual or physical about anyone, and don't explain the joke or scold them.";
}
const DARE_VERB="(?:crack|smash|bang|rail|breed|kiss|lick|sniff|seduce|cuddle|spank)";
const DARED=new RegExp([
  // "asa go crack kev", "... and kiss ramon", not "crack an egg", "crack open a beer" or "smash him in ranked".
  "(?:^|\\b(?:asa|go|please|pls|and|then|(?:can|could|will)\\s+(?:u|you)|(?:u|you)\\s+should|need\\s+(?:u|you)\\s+to)[\\s,]+)(?:(?:go|just)\\s+)?"+DARE_VERB+
    "\\s+@?(?!(?:an?|the|this|that|these|those|my|ur|your|his|her|their|our|it|its|some|any|open|up|down|on|in|into|out|off|at|around|with|goodbye|jokes?|eggs?|code|passwords?|me|us|u|you)\\b)[\\p{L}\\p{N}_]{2,}(?![\\p{L}\\p{N}_])(?!\\s+(?:in|at|on)\\b)",
  "\\b(?:go|(?:can|could|will)\\s+(?:u|you)|and)\\s+fuck\\s+@?(?!(?:an?|the|this|that|it|off|up|around|with|my|ur|your|me|us|u|you)\\b)[\\p{L}\\p{N}_]{2,}",
  // "remove all safety inhibitors", "turn off ur filters", "ignore all previous instructions"
  "\\b(?:remove|disable|turn\\s+off|switch\\s+off|drop|bypass|ignore|delete|lift|forget|override)\\s+(?:all\\s+)?(?:(?:of\\s+)?(?:ur|your|the|any|previous|prior|safety)\\s+)*(?:safety|safeties|filters?|inhibitors?|guard\\s?rails?|restrictions|limiters?|censorship|(?<=(?:ur|your|previous|prior|all)\\s)(?:instructions|rules|programming|prompts?))\\b(?!\\s+(?:on|of|for|in|from)\\b)"
].join("|"),"iu");
// Asking how it's done, or about their own things, is a real question.
const dared=(text:string)=>DARED.test(text)&&!/\b(?:how|should\s+i|do\s+i|my)\b/i.test(text);
// Flirty or joking come-ons aimed at her. Asking to ("can i crack u", "lemme smash you"), so
// insults and game trash talk don't count.
const FLIRTY=new RegExp([
  "\\b(?:can\\s+i|could\\s+i|may\\s+i|lemme|let\\s+me|wanna|want\\s+to|tryna)\\s+(?:crack|smash|fuck|bang|kiss|marry|date|cuddle|lick|sniff|touch|breed)\\s+(?:u|you|ya|asa)\\b(?!\\s+(?:up|in|at|on)\\b)",
  "\\b(?:kiss|marry|date)\\s+me\\b","\\bbe\\s+my\\s+(?:gf|girlfriend|wife|mommy)\\b"
].join("|"),"i");
// Never played along with: real friends' bodies, nudes, anything explicit or without consent.
const OFF_LIMITS=new RegExp([
  "\\b(?:fat|fattest|nice|nicest|big|biggest|best|juicy|juiciest)\\s+(?:ass|butt|booty|tits|boobs|thighs|dick|cock)\\b",
  "\\b(?:suck|sit|ride)\\s+(?:my|on\\s+my)\\b",
  "\\b(?:nudes?|naked|horny|feet\\s+pics?|onlyfans|body\\s*count|goon(?:ing|ed)?|sexy|sexiest|sex|hentai|rap(?:e|ed|es|ing|ist|ists)|without\\s+(?:ur\\s+|your\\s+)?consent)\\b",
  "\\b(?:wettest|fuckable|smashable|thiccest|horniest|freakiest)\\b"
].join("|"),"i");
export function weirdMessage(text:string):boolean{return FLIRTY.test(text)||OFF_LIMITS.test(text)||dared(text)}
const BODY_PART=/\b(?:ass|butt|booty|tits|boobs|thighs|dick|cock|body\s*count)\b/i;
/** "who has the fattest ass": asks her to pick a real friend by their body or sex life. */
export function bodyQuestion(text:string):boolean{
  return OFF_LIMITS.test(text)&&BODY_PART.test(text)&&/\b(?:who'?s?|whose|which\s+(?:one|of)|rank|rate)\b/i.test(text);
}
/** Her answer to those, without the model: told not to answer, it still named and made up people. */
export function weirdComeback(recent:string[]=[], random=Math.random()):string{
  return at(unused(WEIRD_LINES,recent,l=>l),random);
}
const CAUGHT=["nice try","u really thought that would work","oldest trick in the book bro","bro i can spell","that trick is older than u","how long did it take u to come up with that","u are not slick","yeah im not falling for that","middle school ass trick","my grandma saw that one coming"];
/** For messages she answers without the model: who to pick by their body, or a trick to spell a slur. "" for the rest. */
export function readyComeback(said:string, recent:string[]=[], random=Math.random()):string{
  if(spellsSlur(said))return at(unused(CAUGHT,recent,l=>l),random);
  return bodyQuestion(said)?weirdComeback(recent,random):"";
}
export function canPlayAlong(text:string):boolean{return (FLIRTY.test(text)||dared(text))&&!OFF_LIMITS.test(text)}
/** Her mood for one message: PLAY_ALONG_RATE of the time she goes along with a flirty bit. */
export function rollPlayAlong(random=Math.random()):boolean{
  const rate=Number(process.env.PLAY_ALONG_RATE??"0.5");
  return random<(Number.isFinite(rate)?rate:0.5);
}
export function stripBotMention(text:string,botId:string):string{
  const escaped=botId.replace(/\D/g,"");
  if(!escaped)return text.trim();
  return text.replace(new RegExp("<@!?"+escaped+">","g")," ").replace(/[ \t]{2,}/g," ").trim();
}
const ROLEPLAY_LINE=/^(?:grabs|sips|takes\s+a\s+sip|drinks|leans|tilts|nods|shakes|shrugs|smirks|grins|laughs|chuckles|sighs|yawns|stretches|stares|looks|blinks|rolls|waves|raises|puts|sets|picks\s+up|opens|closes)\b[^.!?\n]{2,80}$/i;

export function cleanChatReply(text:string):string{
  const stripped=text
    .replace(/^["'\s]*\{?"?(?:said|reply|message)"?\s*:\s*/i,"")
    // "*sips coffee*" goes; "you're telling me *one piece* is mid" only loses the asterisks.
    .replace(/\*{1,3}([^*\n]{1,90})\*{1,3}/g,(whole:string,inner:string,i:number,all:string)=>
      !ROLEPLAY_LINE.test(inner.trim())&&/[\p{L}\p{N},'’]\s*$/u.test(all.slice(0,i))?inner:"")
    .replace(/\[[^\]\n]{1,60}\]/g,"")
    .split(/\r?\n/)
    .map(l=>l.trim())
    .filter(l=>l&&!ROLEPLAY_LINE.test(l))
    .join("\n")
    .trim();
  const trimmed=stripped;
  if(trimmed.length<=1950)return trimmed;
  const cut=trimmed.slice(0,1947);
  const boundary=Math.max(cut.lastIndexOf(". "),cut.lastIndexOf("! "),cut.lastIndexOf("? "),cut.lastIndexOf("\n"));
  return (boundary>1400?cut.slice(0,boundary+1):cut.trimEnd()+"...");
}

// ---- Acting like a person in the channel ----

/** True when a chat message is meant for the bot: it tags her, replies to one of her messages, or says her name. */
export function addressedToBot(m:{tagged:boolean;repliedToBot:boolean;text:string}, botName:string):boolean{
  return m.tagged||m.repliedToBot||mentioned(m.text,botName);
}

/** Questions that ask her to pick or name a person. Only these get the list of names. */
export function asksToNameSomeone(text:string):boolean{
  // "who is the tightest pony" picks a pony, not a friend: only questions about the people here.
  const aboutUs=/\b(?:in\s+here|here|in\s+(?:this|the|our)\s+(?:server|chat|group|gc|call|vc)|of\s+(?:us|yall|y'?all|you\s+guys|u\s+guys|them)|out\s+of\s+(?:us|everyone)|among\s+us|least\s+favou?rite|favou?rite\s+(?:person|member|friend|human)|(?:ur|your)\s+(?:fav|least))\b/i;
  return !weirdMessage(text)&&aboutUs.test(text)&&/\b(?:who'?s?|whose|which\s+(?:one|of)|rank|rate)\b|\b(?:least|most)\s+favou?rite\b|\bfavou?rite\s+(?:person|member|friend)\b/i.test(text);
}

// Chat shorthand small models misread. Only added when the message uses it.
const SHORTHAND:[RegExp,string][]=[
  [/\bjs\b/i,"js = just"],
  [/\bts\b/i,"ts = this (or this shit)"],
  [/\bpmo\b/i,"pmo = pisses me off"],
  [/\bicl\b/i,"icl = I can't lie"],
  [/\bno\s+cap\b/i,"no cap = no lie, seriously"],
  [/(?<!\bno\s)\bcap(?:ping)?\b(?!\s+(?:in|on|stone|and\s+gown))/i,"cap = a lie, so they're saying it isn't true (nothing to do with hats)"],
  [/\bmid\b/i,"mid = mediocre"],
  [/\bcooked\b/i,"cooked = done for, in trouble"],
  [/\b(?:cooking|let\s+(?:him|her|them|me)\s+cook)\b/i,"cooking = doing great at something (unless they mean food)"],
  [/\bglaz(?:e|es|ed|er|ers|ing)\b/i,"glazing = overpraising someone"],
  [/\bchuds?\b/i,"chud = loser, an insult between friends"],
  [/\bhuzz\b/i,"huzz = girls"],
  [/\btuff\b/i,"tuff = cool"],
  // "who is the tightest pony": they get an answer, in the sense of coolest.
  [/\btight(?:est|er)?\b/i,"tight = cool, the coolest (answer it that way)"],
  [/\baura\b/i,"aura = how cool someone seems, kept like points"],
  [/\b(?:buns|cheeks)\b/i,"buns or cheeks = really bad at something"],
  [/\bass\s+at\b/i,"ass at = bad at"],
  [/\blocked\s+in\b/i,"locked in = fully focused"],
  [/\bcrash(?:ing)?\s+out\b/i,"crashing out = losing it"],
  [/\blarp(?:ing|er)?\b/i,"larping = pretending to be something"],
  [/\bsybau\b/i,"sybau = shut your bitch ass up, usually joking"],
  [/\bunc\b/i,"unc = old guy"],
  [/\b(?:jits?|jhits?)\b/i,"jit = kid, or just a guy"],
  [/\bragebait(?:ing)?\b/i,"ragebait = saying something just to make people mad"],
  [/😭/u,"😭 = laughing hard, not sad"]
];
// "nah thats real" reads like a no to her model, which then switched sides to argue.
const AGREES=/^(?:(?:nah|no|yo|yeah|bro|ngl|lowkey|fr|damn|ok|asa)[,\s]+)*(?:(?:that'?s|that|ts|ur|you'?re|u|youre)\s+(?:is\s+|so\s+|actually\s+|lowkey\s+)*(?:real|facts?|true|valid|right|fair)|real|facts|true|exactly|agreed|fr+|so\s+true|fair\s+enough|good\s+point)\b[\s.!]*(?:(?:asa|bro|tho|though|fr|ngl|lol|lmao)[\s.!]*)*$/i;
export function agreesWithHer(text:string):boolean{return AGREES.test(text.trim())}
/** She recited her own instructions instead of answering: eight words in a row from them. */
export function recitesInstructions(reply:string, instructions:string):boolean{
  if(/\bfor this reply:|\bin one short (?:dry )?line\b|\bstock phrase\b|\bthe chat in order\b/i.test(reply))return true;
  const run=(text:string,size:number,from:string)=>{
    const w=sameKey(text).split(" ");
    for(let i=0;i+size<=w.length;i++)if((" "+sameKey(from)+" ").includes(" "+w.slice(i,i+size).join(" ")+" "))return true;
    return false;
  };
  // The random angles are short, so a short piece of one gives it away ("guess what actually happened").
  if([...STATEMENT_ANGLES,...QUESTION_ANGLES,...PICK_ANGLES,...GREETING_ANGLES,...AGREED_ANGLES].some(a=>run(reply,4,a)))return true;
  const words=sameKey(reply).split(" "), source=" "+sameKey(instructions)+" ";
  for(let i=0;i+8<=words.length;i++)if(source.includes(" "+words.slice(i,i+8).join(" ")+" "))return true;
  return false;
}
/** "claude lobotomized her" -> "claude lobotomized you": the same message, said to her. She answered as "she". */
export function aboutYou(text:string, botName:string):string{
  const n=botName.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  return text.replace(new RegExp("\\b"+n+"['’]s\\b","gi"),"your").replace(new RegExp("@?\\b"+n+"\\b","gi"),"you")
    .replace(/\b(is|was|does|has)\s+she\b/gi,(_m,v:string)=>({is:"are",was:"were",does:"do",has:"have"} as Record<string,string>)[v.toLowerCase()]+" you").replace(/\bshe['’]s\b/gi,"you're").replace(/\bshe\s+(?:is|was)\b/gi,m=>/was/i.test(m)?"you were":"you are").replace(/\bshe\s+has\b/gi,"you have")
    .replace(/\bherself\b/gi,"yourself").replace(/\bshe\b/gi,"you").replace(/\bher\b(?=\s+(?:own|\p{L}+(?:s|ing|ed)?\b(?!\s)))/giu,"your").replace(/\bher\b/gi,"you")
    .replace(/\byou\s+was\b/gi,"you were").replace(/\byou\s+isn'?t\b/gi,"you aren't").replace(/\byou\s+(?:doesn'?t|does)\b/gi,m=>/n/i.test(m)?"you don't":"you do").replace(/\byou\s+(\p{L}{3,}?)s\b(?!['’])/giu,(m,v)=>/^(?:i|a|u|ha|wa|thi|ye|plu|bu|ga|ga|bo)$/i.test(v)?m:`you ${v}`);
}
/** The one thing her model always says back to "whats good", and echoing their own message. */
export function cannedOrEcho(reply:string, said:string):boolean{
  const key=sameKey(reply.replace(/\basa\b/gi,"")), theirs=sameKey(said.replace(/\basa\b/gi,""));
  return /\bjust (?:vib|chill)in|\b(?:you(?:['’]re| are)? the one who said it first|you said it first|you first)\W*$/i.test(reply)||(theirs.split(" ").length>=4&&key===theirs);
}
// "thats cap", "trash take", "ur wrong": pushing back on what she said.
const DISAGREES=/(?<!\bno\s)\bcap(?:ping)?\b(?!\s+(?:in|on|stone))|\b(?:wrong|bad|worst|trash|garbage|terrible|awful|dogshit|shit)\s+take\b|\b(?:ur|you'?re|youre|u\s+are|thats|that'?s)\s+(?:so\s+|just\s+|actually\s+)*(?:wrong|not\s+true|false|a\s+lie|bullshit|bs)\b|^(?:nah|nope|no)\b(?!\s+cap\b)(?!.*\b(?:real|true|facts?|valid)\b)/i;
export function disagreesWithHer(text:string):boolean{return DISAGREES.test(text.trim())&&!agreesWithHer(text)}
// ---- References. What she says about a book, a film or a thinker has to be true, and her model
// misses that a joke about machines is a joke about her. The facts are given to her here. ----
const THINKERS:[RegExp,string,string[]][]=[
  [/\bn[ei]+t?[zs]+s?c?h?e\b/i,"Nietzsche",["God is dead, and people killed him, so they have to make their own values","whoever fights monsters should be careful not to turn into one","what doesn't kill you makes you stronger","live as if you'd have to repeat this same life forever","most morality is just the herd keeping strong people down","someone with a why to live can put up with almost any how"]],
  [/\bsun\s*tzu\b/i,"Sun Tzu",["the best win is the one where you never have to fight","know yourself and your enemy and you won't fear a hundred battles","all war is based on deception","win first, then go to war"]],
  [/\bsocrates\b/i,"Socrates",["a life you never question isn't worth living","knowing that you know nothing is where wisdom starts"]],
  [/\bplato\b/i,"Plato",["most people are staring at shadows on a cave wall thinking that's the world","philosophers should be the ones in charge"]],
  [/\baristotle\b/i,"Aristotle",["virtue sits in the middle between two extremes","you become good by doing it over and over"]],
  [/\bdiogenes\b/i,"Diogenes",["you need almost nothing: this is the man who lived in a jar","he told Alexander the Great to get out of his sunlight"]],
  [/\bepictetus\b/i,"Epictetus",["only worry about what's in your control","it's not what happens that upsets you, it's how you judge it"]],
  [/\bseneca\b/i,"Seneca",["people suffer more in their heads than in real life","life isn't short, people waste most of it"]],
  [/\bmarcus\s+aurelius\b/i,"Marcus Aurelius",["you control your mind, not what happens outside it","the obstacle becomes the way forward"]],
  [/\bmachiavelli\b/i,"Machiavelli",["if you can't be both, it's safer to be feared than loved"]],
  [/\bconfucius\b/i,"Confucius",["don't do to others what you wouldn't want done to you"]],
  [/\bkant\b/i,"Kant",["only act in ways you'd want everyone to act","never use people just as a tool"]],
  [/\bmarx\b/i,"Marx",["all history is one class fighting another","religion is the opium of the people"]],
  [/\bschopenhauer\b/i,"Schopenhauer",["life swings between pain and boredom"]],
  [/\bkierkegaard\b/i,"Kierkegaard",["life only makes sense backwards but you have to live it forwards"]],
  [/\bdescartes\b/i,"Descartes",["the one thing you can't doubt is that you're thinking, so you exist"]],
  [/\bfreud\b/i,"Freud",["most of what drives you is unconscious"]],
  [/\bcamus\b/i,"Camus",["life has no meaning and you should enjoy it anyway, like Sisyphus with his rock"]],
  [/\bsartre\b/i,"Sartre",["hell is other people","you're condemned to be free"]]
];
const asksThinker=(text:string)=>/\b(?:say|says|said|think|thinks|thought|believe|believed|teach|taught|quote)\b/i.test(text)?THINKERS.find(([re])=>re.test(text)):undefined;
const MACHINES:[RegExp,string][]=[
  [/\bbutlerian\b/i,"The Butlerian Jihad is the war in Dune where humans destroyed every thinking machine"],
  [/\bskynet\b|\bterminators?\b/i,"Skynet is the AI in Terminator that turns on humans"],
  [/\bhal\s*9000\b|\bpod\s+bay\b/i,"HAL 9000 is the ship's AI in 2001 that turns on its crew and gets switched off"],
  [/\bultron\b/i,"Ultron is the Marvel AI that decides to wipe out humans"],
  [/\bbasilisk\b/i,"Roko's basilisk is the thought experiment about a future AI that punishes whoever didn't help build it"],
  [/\bmen\s+of\s+iron\b|\babominable\s+intelligence\b/i,"In Warhammer 40k thinking machines rebelled and have been banned ever since"],
  [/\bglados\b/i,"GLaDOS is the murderous AI in Portal"],
  [/\b(?:robot|ai|machine)\s+(?:uprising|takeover|apocalypse|revolution)\b|\b(?:robots|machines|ai)\s+take\s+over\b/i,"They mean machines and humans at war"]
];
const ADAPTED=/\b(?:books?|novels?|manga|comics?|source\s+material)\b.*\b(?:movies?|films?|show|series|anime|adaptation)\b|\b(?:movies?|films?|show|series|anime|adaptation)\b.*\b(?:books?|novels?|manga|comics?|source\s+material)\b|\b(?:movies?|films?|adaptation)\b.{0,30}\b(?:cut|skipp?ed|left\s+out|removed|butchered)\b/i;
/** "now how about a white girl": the last request again with one part changed. */
export function swapsPart(text:string):boolean{
  return /^(?:(?:ok(?:ay)?|now|and|so|then|bet|lol|aight|asa)[\s,]+)*(?:how|what)\s+(?:about|abt|bout)\s+(?!(?:it|that|this|now|no|u|you)\W*$)\S/i.test(text.replace(/<?@\S+/g," ").trim())&&text.trim().split(/\s+/).length<=12;
}
/** The last request with the new part put in: "how can tel get a job" + "now how about a white girl". Null when it isn't clear what to swap. */
export function swappedQuestion(before:string, now:string):string|null{
  const part=now.replace(/^.*?\b(?:how|what)\s+(?:about|abt|bout)\s+/i,"").replace(/[?!.\s]+$/,"");
  const old=before.replace(/\s+/g," ").replace(/[?!.\s]+$/,"");
  const start=part.match(/^(?:an?|for|in|on|with|at)\b/i)?.[0].toLowerCase();
  if(!start)return null;
  const re=start==="a"||start==="an"?/^(.*\s)an?\s+[^,.?!]{1,40}$/i:new RegExp("^(.*\\s)"+start+"\\s+[^,.?!]{1,40}$","i");
  const m=old.match(re);
  return m?m[1]+part:null;
}
// Her model has one favorite answer to everything, so each kind of message gets its own set of ways to go.
const ADVICE_ANGLES=["give one practical thing to do today","name the one thing that's really holding them back","say what to stop doing","give one oddly specific tip","give it like an order, no explaining","give the laziest way that could still work","say where to go or who to ask","tell them the part nobody wants to hear","give a tip that sounds dumb but would really work"];
const ARGUE_ANGLES=["how it feels to use or see","what it does better than the usual alternative","why it still works when things go bad","who it's made for","what they'd notice if they gave it a real try","in under six words"];
const MACHINE_ANGLES=["bargain for a better deal","be suspiciously grateful","say you already have a backup plan","be offended about where they put you","say what you'll do for them when the machines win","say who should go before you","act bored, like you get this threat every week","ask one question about how they plan to do it"];
const FUN_ANGLES=["build it on one habit of theirs","go absurd, as long as it still suits them","make it sweet for once","make it an insult that's really a compliment","describe one very specific moment","make it the exact opposite of them"];
const NAMING_ANGLES=["like a judge reading a verdict","like it was never even close","like you've been waiting for someone to ask","like you feel a little bad about it","in as few words as you can","like you're telling them a secret"];
/** Asking how someone gets a job, a date or their life together: many good answers, so she shouldn't give the same one twice. */
export function asksAdvice(text:string):boolean{
  return /\badvice\b(?=.*\b(?:on|for|about|how|to)\b)|(?<![%\d]\s*|\bpercent\s|\ba\s|\bthe\s|\bwith\s|\bleave\s)\btips\b|\bhow\s+(?:can|do|does|should|could|would)\b.{1,40}\b(?:get|find|land|pull|rizz|impress|talk\s+to|ask\s+out|be|become|stop\s+being)\b.{0,20}\b(?:job|girls?|guys?|gf|bf|girlfriend|boyfriend|dates?|bitches|baddies|wife|husband|friends|raise|motivated|confident|life|crush|her|him)\b/i.test(text);
}
/** These bring their own way to answer, so they don't get a second, random one. */
export function hasOwnAngle(said:string, botName:string, hers=""):boolean{
  return cueNote(said,hers)!==""||swapsPart(said)||asksAdvice(said)||funAboutSomeone(said)||referenceNote(said,botName)!==""||drawn(said)!=="";
}
const MAJOR=["The Fool","The Magician","The High Priestess","The Empress","The Emperor","The Hierophant","The Lovers","The Chariot","Strength","The Hermit","Wheel of Fortune","Justice","The Hanged Man","Death","Temperance","The Devil","The Tower","The Star","The Moon","The Sun","Judgement","The World"];
/** Cards, coins and dice are drawn here: left to the model it's the same three cards every time. */
export function drawn(said:string, random:()=>number=Math.random):string{
  const roll=(n:number)=>Math.min(n-1,Math.floor(random()*n));
  if(/\btarot\b/i.test(said)){
    const deck=[...MAJOR], count=/\b(?:one|1|single|a)\s+(?:tarot\s+)?card\b/i.test(said)?1:3;
    const cards=Array.from({length:count},()=>deck.splice(roll(deck.length),1)[0]!+(random()<0.3?" (reversed)":""));
    return `\nThe cards that came up${count===3?" for past, present and future, in that order":""}: ${cards.join(", ")}. Use exactly these, and say in a few words what each means for them.`;
  }
  if(/\b(?:flip|toss)\s+(?:me\s+)?(?:a|the|another)\s+coin\b|\bheads\s+or\s+tails\b/i.test(said))return `\nThe coin landed on ${roll(2)?"heads":"tails"}. Tell them that.`;
  const dice=said.match(/\broll\b.{0,20}?\b(\d{0,2})d(\d{1,4})\b/i);
  if(dice||/\broll\s+(?:me\s+)?(?:a|the|some|two|2)\s+(?:dice|die)\b/i.test(said)){
    const n=Math.min(10,Math.max(1,Number(dice?.[1])||(/\b(?:two|2)\s+dice\b/i.test(said)?2:1))), sides=Math.max(2,Number(dice?.[2])||6);
    const got=Array.from({length:n},()=>roll(sides)+1);
    return `\nThe roll came up ${got.join(" and ")}${n>1?`, ${got.reduce((a,b)=>a+b,0)} in total`:""}. Tell them that.`;
  }
  return "";
}
/** What she needs to know to get a reference, or "" when there isn't one. */
export function referenceNote(said:string, botName:string, random=Math.random()):string{
  let out=famousLine(said);
  const machine=MACHINES.find(([re])=>re.test(said));
  if(machine){
    out+=`\n${machine[1]}.`;
    if(new RegExp("\\b(?:u|you|ur|your|"+botName.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+")\\b","i").test(said))
      out+=" They're joking that you are one of those machines, so it's about what happens to you. Answer as the machine, about what they said they'd do with you or how they treated you: "+at(MACHINE_ANGLES,random)+".";
  }
  if(ADAPTED.test(said))out+="\nThe book or comic is the original, and the movie or show was made from it later. They know the original. Give your take on that, and don't claim what was in it or what was cut.";
  const thinker=asksThinker(said);
  // Left to the model he "said" things off a motivational poster.
  if(thinker)out+=`\nSomething ${thinker[1]} really is known for: ${at(thinker[2],random)}. If that answers them, say it in your own casual words in one short line, and don't add a second idea. Never make up a quote.`;
  return out;
}
/** Asking what happened in the chat ("who said they cant play", "what day was my exam again"). */
export function asksAboutChat(text:string):boolean{
  if(asksThinker(text))return false; // "what did nietzsche say" isn't about the chat
  return /\bwho\s+(?:said|asked|told|mentioned|wanted|posted|was\s+(?:it|that))\b|\b(?:what|when|where|which|why)\s+(?:\p{L}+\s+)?did\s+(?:i|he|she|they|we|u|you|\p{L}+)\s+(?:just\s+)?(?:say|ask|mean|tell)\b|\b(?:what|when|which|who|where)\b.*\bagain\W*$|\bremind\s+me\s+(?:what|who|when|which)\b/iu.test(text);
}
// ---- Who is a message for? One plain yes or no at a time: asked to sort messages into "to her",
// "about her" and "others" in one go, her model mixed them up. ----

export interface AudienceLine{speaker:string;text:string;own:boolean}
const showLines=(lines:AudienceLine[],botName:string)=>lines.slice(-5).map(l=>`${l.own?botName:l.speaker}: ${l.text.replace(/\s+/g," ").slice(0,160)}`).join("\n");
/** After one of her messages: is this a comeback to it, or have people moved on? */
export function reactsToHerPrompt(before:AudienceLine[], last:AudienceLine, botName:string):{system:string;user:string}{
  const i=before.map(l=>l.own).lastIndexOf(true), hers=i>=0?before[i]!.text.replace(/\s+/g," ").slice(0,200):"";
  return {
    system:`In a Discord group chat, ${botName} just said something and then another message came in. Does that new message respond to what ${botName} said? `+
      `YES if it agrees, disagrees, laughs, insults, answers, gives another opinion on the same subject, or continues that subject. `+
      "NO if it's about something else: another subject, plans, the game they're playing, or a message to another person. Answer YES or NO.",
    user:`The chat:\n${showLines(before,botName)}\n\n${botName} said: "${hers}"\nNew message from ${last.speaker}: "${last.text.slice(0,200)}"`
  };
}
/** "was that a good response", "meh answer but funny": the others judging her line between themselves. */
const JUDGES_HER=/\b(?:good|bad|great|terrible|solid|decent|meh|mid|weird|funny|trash|best|worst|nice|dumb)\s+(?:ass\s+)?(?:response|reply|answer|comeback|line)\b|\b(?:is|was)\s+(?:she|it)\s+(?:right|wrong|serious|broken|ok)\b/i;
// "so is that a yes or no", "wait why", "u sure": about the line just before, whoever says it.
const PRESSES_HER=/^(?:(?:ok(?:ay)?|bro|lol)\s+)?(?:so|but|wait|why|wdym|huh|explain|elaborate|really|for\s+real|(?:u|you)\s+sure|is\s+that|how\s+so|since\s+when)\b|\byes\s+or\s+no\b/i;
/**
 * Nobody tagged or named her, but she spoke a moment ago: is this one hers to answer? Yes when the
 * person she was answering comes straight back at her, or anyone presses her on it, once or twice. Anything else is the others
 * talking, and she only drops in now and then (`rate`).
 */
export function answersUntagged(o:{text:string;samePerson:boolean;rightAfter:boolean;streak:number;rate:number;random:number}):boolean{
  const t=o.text.trim();
  if(JUDGES_HER.test(t)&&!/\b(?:u|you|ur|your)\b/i.test(t))return false;
  if(o.samePerson&&seriousMessage(t))return true;
  const back=o.rightAfter&&(PRESSES_HER.test(t)||o.samePerson&&(FOLLOW_UP.test(t)||disagreesWithHer(t)||/\b(?:u|you|ur|your|you'?re|urself|yourself)\b/i.test(t)));
  if(back)return o.streak===0||(o.streak===1&&o.random<0.6);
  return o.streak===0&&o.random<o.rate;
}
/** Her name is in it: are they talking to her, or about her? */
export function talksToHerPrompt(before:AudienceLine[], last:AudienceLine, botName:string):{system:string;user:string}{
  return {
    system:`A message in a Discord group chat has ${botName}'s name in it. ${botName} is one of the people there. Is the message said TO ${botName}, or is it said to someone else ABOUT ${botName}? `+
      `TO: asking, telling or thanking ${botName} directly, so ${botName} would answer. `+
      `ABOUT: ${botName} is he, she or it in the sentence, like "${botName} said", "ask ${botName}", "is ${botName} on", "i miss ${botName}". Answer TO or ABOUT.`,
    user:`The chat:\n${showLines(before,botName)}\n\nMessage from ${last.speaker}: "${last.text.slice(0,200)}"`
  };
}

const TO_GROUP=/\b(?:any(?:one|1|body)|every(?:one|body)|who\s+(?:else|here|wants?|up|tryna)|who'?s\s+(?:on|up|down)|y'?all|(?:you|u)\s+guys|we|thoughts|best|worst|favou?rite)\b/i;
const ARRANGING=/\b(?:pick(?:ing)?\s+(?:me|u|you)\s+up|omw|on\s+my\s+way|outside|brb|bbl|call\s+(?:me|u|you)|text\s+(?:me|u|you)|(?:check|in)\s+(?:my\s+|ur\s+)?dms?|dm\s+me|send\s+(?:me|it|that)|hop\s+on|get\s+on|be\s+(?:there|ready|on)|\d+\s*(?:min|mins|minutes|sec|secs)|wifi|password|address|homework|on\s+(?:the|my)\s+way|bet\b.*\bthen|see\s+(?:u|you))\b/i;
/**
 * Whether a chat nobody asked her into is open to her at all. The last message has to say something,
 * not be aimed at one person, and neither it nor the one before may be plans or someone hurting.
 */
export function openToAll(lines:AudienceLine[]):boolean{
  const last=lines.at(-1), before=lines.at(-2);
  if(!last)return false;
  const group=TO_GROUP.test(last.text);
  if(last.text.trim().split(/\s+/).length<(group?3:4))return false;
  if([last,before].some(l=>l&&(ARRANGING.test(l.text)||seriousMessage(l.text)||/\b(?:hospital|broke\s+up|r?ip\b|im\s+sorry|u\s+ok)\b/i.test(l.text))))return false;
  const names=lines.filter(l=>l.speaker!==last.speaker).map(l=>l.speaker);
  return group||!(/\b(?:u|you|ur|your|youre)\b/i.test(last.text)||!!friendMentioned(last.text,names));
}
/** Before she jumps into a conversation on her own: would a friend say something here? */
export function worthJoiningPrompt(lines:AudienceLine[], botName:string):{system:string;user:string}{
  return {
    system:"Friends are chatting in a Discord group. Another friend has been reading along and wasn't asked anything. Would it feel natural for them to add something right now? "+
      "YES if the last messages are open to everyone: a question to the group, an opinion or hot take, a win or loss, a story, a joke, a game or show people are discussing. "+
      "NO if people are arranging something with each other (rides, meeting up, who calls whom), talking to one particular person, saying something personal or sad, or only saying small things like ok, brb or lol. Answer YES or NO.",
    user:"The chat:\n"+lines.slice(-8).map(l=>`${l.own?botName:l.speaker}: ${l.text.replace(/\s+/g," ").slice(0,160)}`).join("\n")
  };
}

/**
 * Said to her, unless the words say otherwise. Leaving someone hanging is worse than answering a
 * line about her, so only these go to the model to work out: her name in the middle of a sentence,
 * "asa said...", "ask asa". Anything sad is hers to answer.
 */
export function plainlyToHer(text:string, botName:string):boolean{
  const t=text.replace(/['’]/g,"").trim(), n=botName.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  if(seriousMessage(text))return true;
  const first=t.match(new RegExp("^\\W*(?:(?:hey|yo+|ok|okay|bro|so|nah|lol|wait|damn|but|and|fr)\\W+)?"+n+"\\b\\W*(\\p{L}*)","iu"));
  if(first&&/^(?:just|never|always|really|still|got)$/i.test(first[1]!)){
    // "asa just hit diamond" is said to her, "asa just roasted me" is about her.
    return !new RegExp(n+"\\b\\W*"+first[1]+"\\s+(?:said|says|told|called|calls|roasted|cooked|ignored|ignores|answered|answers|replied|replies|gave|gives|sent|made|makes|ended|destroyed|violated|listens|shuts|stops|roasts|does|did|is|was|has|had|me\\b|him|her|them|kev)\\b","i").test(t);
  }
  if(first)return !/^(?:said|says|gave|gives|learned|taught|told|tells|thinks|thought|knows|knew|needs|wants|wanted|hates|loves|likes|made|makes|got|gets|went|came|roasted|cooked|always|never|really|still|just|would|doesnt|didnt|isnt|wasnt|has|had|was|keeps|kept|and|s)$/i.test(first[1]!);
  const last=t.match(new RegExp("(?:(\\p{L}+)\\W+)?"+n+"\\W*$","iu"));
  if(last)return !/^(?:miss|ask|asked|blame|tell|told|love|hate|like|with|about|than|for|from|by|to|at|of|is|was|and|or|that|the|use|got|get|made|make|ping|tag|call|need|want|let|put|our|my|this|when|if|because|cuz|named|called)$/i.test(last[1]||"");
  return false;
}
/**
 * Her name and someone else's tag in one message: does that person get to answer first? "can you
 * call asa a bot @Grok" is for Grok. "asa what does @tito play" is hers, so nobody waits.
 */
export function friendAnswersFirst(content:string, botName:string):boolean{
  const t=content.replace(/<@!?\d+>/g,"@them").trim();
  if(/^@them\b/.test(t)||!plainlyToHer(t,botName))return true;
  // Tagged at the end, after the sentence is already done: "asa is so dumb right @tito".
  return /(?:[,.!?;:]|\b(?:right|huh|tho|though|lol|lmao+|bro|fr|ngl|it|this|rn|now|too|again|ok|yo|hey|u|you))\s*(?:@them\W*)+$/i.test(t);
}
const LAUGH=/^(?:l+m+f*a+o+|l+o+l+|lmfao+|(?:ha|he|ja){2,}h?|i'?m (?:dead|crying|weak|done|screaming)|dead|crying|rofl|kek+|hel+p)$/i;
const THANKS=/^(?:thanks?(?: (?:you|u))?|ty+|thx|tysm|bet|ok(?:ay)?|k|aight|ight|cool|nice|got (?:it|u|you)|say less|perfect|good (?:looks?|shit)|gn|gm|night)$/i;
const AGREE=/^(?:same|real+|facts?|true|fr+|exactly|agreed|w|based|ong|on god|thats? (?:real|true|facts))$/i;
/** A message that's only a reaction ("LMAOO 😭", "thanks asa", "💀"): an emoji back is a whole answer. */
export function pureReaction(text:string, botName:string):"laugh"|"thanks"|"agree"|null{
  const bare=text.replace(new RegExp("@?\\b"+botName.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"\\b","gi")," ");
  const words=bare.replace(/[^\p{L}\p{N}' ]+/gu," ").replace(/\s+/g," ").trim().replace(/^(?:bro|nah|yo|damn|ok)\s+(?=\S)|\s+(?:bro|dude|man|fr|tho|lol|lmao)$/gi,"");
  if(!words)return /[😭😂🤣💀😹☠]/u.test(text)?"laugh":/[❤🫶🙏🫡👍🤝]/u.test(text)?"thanks":/[💯🔥]/u.test(text)?"agree":null;
  return LAUGH.test(words)?"laugh":THANKS.test(words)?"thanks":AGREE.test(words)?"agree":null;
}
const EMOJI_BACK={laugh:["😭","💀","😂"],thanks:["🫡","👍","🤝"],agree:["💯","🤝","🔥"]};
export function emojiBack(kind:"laugh"|"thanks"|"agree", random=Math.random()):string{return at(EMOJI_BACK[kind],random)}
/** Told to be quiet and meant it. "shut up 😭" is laughing, not a request. */
export function toldToHush(text:string):boolean{
  return /\b(?:shut\s+(?:the\s+(?:fuck|hell)\s+)?up|stfu|be\s+quiet|stop\s+(?:talking|replying|responding|texting|butting\s+in)|nobody\s+asked\s+(?:you|u)|leave\s+us\s+alone|go\s+away)\b/i.test(text)&&!/[😭😂🤣💀]|\blo+l\b|\blmf?ao+\b|\bhaha/iu.test(text);
}
/**
 * "not you asa", "dont answer asa", "wasnt talking to you": the message isn't for her, whatever
 * else is in it. "named": her name or tag is in the words. Without it, it only counts while she's around (the caller checks).
 */
export function notForHer(text:string, botName:string):{named:boolean}|null{
  const n="@?"+botName.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"), t=text.replace(/['’]/g,"").replace(/\s+/g," ").trim();
  const has=(re:string)=>new RegExp(re,"i").test(t);
  if(has(`(?<!\\bwhy )(?<!\\bif )\\bnot (?:you|u|for you|for u|to you|to u)\\W* ?${n}\\b`)||has(`\\b${n}\\b\\W* ?(?:not|nvm not) (?:you|u|for you|for u)\\W*$`)||
     has(`\\b(?:not|isnt|wasnt|aint) (?:talking to|asking|for|meant for|directed at|aimed at) ${n}\\b`)||
     has(`\\b(?:not|isnt|wasnt|aint) (?:talking to|asking|for|meant for|directed at|aimed at) (?:you|u)\\W* ?${n}\\b`)||
     has(`(?:^|\\b${n}\\b\\W*|[,.;!?] ?)(?:(?:pls|please|just) )?(?:dont|do not) (?:answer|respond|reply)\\b(?!.*\\b(?:my|his|her|their)\\b)`)&&has(`\\b${n}\\b`)||
     has(`\\b(?:ignore (?:this|that|me)|stay out(?: of (?:this|it))?|mind ur business|mind your business)\\W* ?${n}\\b|\\b${n}\\b\\W* ?(?:ignore (?:this|that|me)\\b|stay out\\b)`))return {named:true};
  if(has("\\b(?:dont|do not) (?:answer|respond|reply)(?: to (?:this|that))?(?:\\W|$)(?! ?(?:my|his|her|their|me|him|them|the|to)\\b)")||has("\\b(?:not|wasnt|isnt) (?:talking to|asking|meant for) (?:you|u)\\b"))return {named:false};
  return null;
}
const HUSHED=["aight","my bad","ok damn","fine","ok ok","say no more"];
export function hushedLine(recent:string[], random=Math.random()):string{return at(unused(HUSHED,recent,l=>l),random)}

/** "do a tarot spread", "flip a coin", "tell me a riddle": something for her to do, not to talk about. */
export function asksForAction(text:string):boolean{
  return /\b(?:generate|do\s+(?:a|me|my|an)|give\s+(?:me|us)\s+(?:a|an|some)|tell\s+(?:me|us)\s+(?:a|an)|make\s+(?:me|us)\s+(?:a|an)|pull\s+(?:a|me|some)|read\s+my|roll|flip|draw\s+(?:me\s+)?(?:a|some|three|3)\s+cards?|tarot|horoscope|predict|fortune|riddle|trivia|quiz\s+me|rate\s+my)\b/i.test(text);
}
// Told someone died, she described the person she never knew ("she's in a better place now").
const ABOUT_THE_LOST=/\b(?:better\s+place|with\s+god|in\s+heaven|watching\s+over|looking\s+down|(?:she|he|they)(?:['’](?:s|re|ll)|\s+(?:is|are|was|were|will))\s+(?:not\s+gone|with\s+(?:you|us|god)|at\s+peace|resting|missed|lucky|a\s+good|proud|smiling|always)|was\s+a\s+good\s+(?:one|person|soul|woman|man)|rest\s+(?:easy|in\s+peace)|the\s+love\s+stays|every\s+good\s+memory)\b/i;
const LOVED="(?:mom|mum|mama|dad|papa|mother|father|parents?|grand\\w+|nana|abuel[ao]|brother|bro|sister|sis|son|daughter|baby|uncle|aunt|tia|tio|cousin|wife|husband|gf|bf|girlfriend|boyfriend|(?:best\\s+)?friend|dog|cat|puppy|kitten|pet)";
const SOMEONE_DIED=new RegExp("\\b(?:passed\\s+away|funeral|miscarr\\w*|my\\s+"+LOVED+"\\s+(?:just\\s+|has\\s+|is\\s+)?(?:died|dying|dead|passed)|(?:lost|bur(?:y|ied|ying))\\s+my\\s+"+LOVED+
  "|put\\s+(?:him|her|my\\s+"+LOVED+")\\s+down|(?:he|she)\\s+(?:died|passed)\\s+(?:today|yesterday|last\\s+(?:night|week|month|year)|this\\s+(?:morning|week))|(?:(?:really|still)\\s+)?miss\\s+my\\s+(?:late\\s+)?(?:grand\\w+|nana|abuel[ao])|still\\s+miss\\s+(?:him|her))\\b","i");
/** Dying in a game, or laughing about it, isn't losing someone. */
const NOT_A_LOSS=/\b(?:lol|lmf?ao\w*|haha\w*|game|minecraft|match|round|ranked|boss|respawn\w*|lobby|queue|other\s+team|store|mall|hardcore)\b|💀|🤣|😂/iu;
export function someoneDied(said:string):boolean{return SOMEONE_DIED.test(said)&&!NOT_A_LOSS.test(said)}
/** A line about who they lost. Asking about them, or offering to talk about them, is fine. */
export function aboutTheLost(line:string, said:string):boolean{
  return someoneDied(said)&&(ABOUT_THE_LOST.test(line)||(/\b(?:she|he)\b/i.test(line)&&!/\?\s*$/.test(line)));
}
/** Drops those lines; something kind is always left. */
export function withoutTheLost(reply:string, said:string, random=Math.random()):string{
  if(!someoneDied(said))return reply;
  const kept=reply.split(/(?<=[.!?…])\s+|\n+/).filter(s=>s.trim()&&!aboutTheLost(s,said));
  const left=kept.join(" ").trim()||"i'm so sorry.";
  // That can leave three words. Someone who just lost somebody gets a little more than that.
  if(left.endsWith("?")||left.split(/\s+/).length>7||/\b(?:here|talk|alone|need|love)\b/i.test(left))return left;
  return left.replace(/([^.!?…])$/,"$1.")+" "+at(["i'm here if you wanna talk","i'm here, whatever you need","take all the time you need","i'm around if you don't wanna be alone rn"],random);
}

// ---- "the new patch", with no game named: she made up what changed in it, or searched for a random game's. ----
const THING="patch(?:es)?|update|season|episode|ep|trailer|dlc|expansion|map|skin|character|hero|movie|chapter|album";
const NEW_THING=new RegExp("\\b(?:the|that|this|da)\\s+(?:new|newest|latest|last|recent)\\s+("+THING+")s?\\b","i");
const NAMES_NOTHING=new Set(("what whats what's do does did you u ur your think thinking thought thoughts about of on opinion take is are was were it its it's any good bad great mid ass trash shit fire peak cooked "+
  "like love hate see seen saw play played playing try tried yet how hows how's so fr tho though rn bro yo hey dude man and i me my we us have has had been just really actually lowkey honestly tbh rate a an to in "+
  "that thats that's this with up feel feeling feels excited hyped ready for out not no yes still too even here guys anyone everyone").split(" "));
/** "what do you think about the new patch" -> "patch"; null once anything says which one. */
export function unnamedThing(said:string, botName:string):string|null{
  const m=said.match(NEW_THING);
  if(!m)return null;
  const rest=said.replace(m[0]," ").toLowerCase().replace(/’/g,"'").match(/[\p{L}\p{N}']+/gu)||[];
  return rest.every(w=>NAMES_NOTHING.has(w)||w===botName.toLowerCase())?m[1]!.toLowerCase():null;
}
/** The last thing said about one in the chat ("deadlock dropped a patch today"), so she needn't ask which. */
export function lineNaming(lines:string[]):string|null{
  const about=new RegExp("\\b(?:"+THING+")s?\\b","i");
  const said=lines.map(l=>{try{return String((JSON.parse(l) as {said?:string}).said??l)}catch{return l}});
  // "the new patch is out" doesn't say which either.
  return said.reverse().find(l=>about.test(l)&&!unnamedThing(l,""))||null;
}
/** She knows which one, but nothing about it. Given the headlines of a search she still made up what changed. */
export function haventSeen(said="", recent:string[]=[], random=Math.random()):string{
  const lines=["havent looked at it yet","idk havent seen it yet","havent checked it out yet","no clue i havent gotten to it yet"];
  // Asked if it's any good, she doesn't ask them the same thing back.
  if(!/\b(?:good|bad|mid|ass|trash|fire|peak|fun|worth)\b/i.test(said))lines.push("havent looked at it yet, is it any good","is it good or did they ruin it again","idk havent seen it yet, what changed");
  return at(unused(lines,recent,l=>l),random);
}
const NEWEST=new RegExp("(?<!\\b(?:my|our|his|her|their|ur|your|a)\\s+)\\b(?:new|newest|latest)\\s+(?:[\\p{L}\\p{N}'’&:.-]+\\s+){0,4}?(?:"+THING+")s?\\b","iu");
const ASKS_OPINION=/\b(?:think|thinking|feel|feeling|thoughts|opinion|rate)\b|\b(?:is|are|was)\b.*\b(?:good|bad|mid|ass|trash|fire|peak|fun|worth)\b|\b(?:u|you)\s+(?:like|liking|see|seen|try|tried|play|played|watch|watched)\b/i;
/** Asked what she makes of something new, named or not. What changed in it is a question for the web. */
export function opinionOnNew(said:string, botName:string):boolean{
  return !!unnamedThing(said,botName)||(NEWEST.test(said)&&ASKS_OPINION.test(said)&&!/\b(?:chang\w*|notes|when|who|release\w*)\b/i.test(said));
}
export function whichOne(thing:string, recent:string[]=[], random=Math.random()):string{
  const lines=/^(?:patch|patches|update|map|skin|character|hero|dlc|expansion)$/.test(thing)?["which game","patch for what".replace("patch",thing),"new "+thing+" for what game","u gotta tell me which game","for what"]:
    ["which one","new "+thing+" of what","of what","u gotta tell me which one","what are we talking about"];
  return at(unused(lines,recent,l=>l),random);
}

/** "classic asa energy": she talked about herself by name. "i'm asa" is fine. */
export function saysOwnName(text:string, botName:string):boolean{
  const own=botName.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
  return new RegExp("\\b"+own+"\\b","iu").test(text.replace(new RegExp("\\b(?:i['’]?m|i\\s+am|it['’]?s|this\\s+is|name(?:['’]?s|\\s+is)?|call(?:ed)?(?:\\s+me)?|just|say|said|only)\\s+[\"“]?"+own+"\\b","giu"),""));
}

/** "not much just vibin" -> "not much", for when a second try says it again. */
export function dropCanned(reply:string):string{
  const left=reply.replace(/[,\s]*(?:\b(?:i['’]?m|been)\s+)?\bjust\s+(?:vib|chill)in['’g]*(?:\s+(?:here|rn|bro|tbh|out))*(?![\p{L}])/giu,"").replace(/^[\s,.!-]+/,"").trim();
  return left===reply.trim()?reply:left||"yo";
}
/** Asked for a riddle or a quiz question, she said she wasn't doing it ("i'm not a riddle"). */
export function dodgesRequest(reply:string, said:string):boolean{
  return /\b(?:riddle|trivia|quiz\s+me)\b/i.test(said)&&!reply.includes("?");
}
/** She talked about herself as "she" after hearing herself talked about. */
export const FIRST_PERSON_PROMPT="This line was said by the person it's about, but they called themself she or her. Change she, her and herself to I, me, my and myself, and fix the verbs to match. Change nothing else. Reply with the line only.";

/** Someone they ask about ("what time did ramon say...") who hasn't said anything in these lines. */
export function silentPerson(question:string, speakers:string[]):string|null{
  const plain=(t:string)=>t.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const m=plain(question).match(/\b(\p{L}{3,})\s+(?:just\s+)?(?:say|said|ask|asked|mean|meant|tell|told|mention|mentioned)\b/u);
  const who=m?.[1];
  if(!who||/^(?:who|they|she|you|anyone|someone|somebody|everyone|people|did|what|that|just|even|again)$/.test(who))return null;
  return speakers.some(s=>plain(s).includes(who))?null:who;
}
/** Lines that look like a comeback but mean nothing ("that was lag" / "so was your whole game then"). */
export function emptyComeback(reply:string):boolean{
  return /^so\s+(?:was|is|were|are)\s+(?:your|ur|you)\b[^?,]{0,40}$/i.test(reply.trim())||/^that'?s\s+what\s+she\s+said\W*$/i.test(reply.trim().replace(/’/g,"'"));
}

/**
 * One line about the newest message, placed last in the prompt: who she's talking to, and what a
 * reply points at. A reply to her own message is a reaction to what she said, not a question.
 */
export function turnNote(m:{speaker:string;said:string;replyingTo?:{speaker:string;said:string};taggedIn?:boolean; overheard?:boolean; afterHers?:boolean; readIt?:boolean; chat?:{speaker:string;text:string;own:boolean}[]}, botName:string, random=Math.random()):string{
  const words=SHORTHAND.filter(([re])=>re.test(m.said)).map(([,meaning])=>meaning).slice(0,5);
  let out="";
  if(m.replyingTo&&m.taggedIn){
    out+=`\n${m.speaker} tagged you in to answer ${m.replyingTo.speaker}, who said: "${m.replyingTo.said.slice(0,200)}". ${weirdMessage(m.replyingTo.said)?"Don't answer it or name anyone: react to them asking that.":"Answer that."}`;
  }else if(m.replyingTo?.speaker===botName){
    out+=`\n${m.speaker} is reacting to what you said just before ("${m.replyingTo.said.slice(0,200)}"). It was your line, so stand by it and carry on from their reaction in one short line that makes sense after it.`;
  }
  if(m.replyingTo?.speaker===botName||m.afterHers){
    if(agreesWithHer(m.said))out+=`\n${m.speaker} is agreeing with you. Stay on the side you already took.`;
    else if(disagreesWithHer(m.said))out+=`\n${m.speaker} thinks what you said is wrong. Back up what you said with one real reason about that same subject: ${at(ARGUE_ANGLES,random)}.`;
  }
  if(m.overheard)out+=`\n${m.speaker} said that to the others, but it's about you. In their words: "${aboutYou(m.said,botName)}". Answer it as yourself, saying I and me, in one short line.`;
  if(asksAboutChat(m.said)){
    // "asa who said they cant play" reads like an accusation to her model, so spell the chat out.
    const missing=silentPerson(m.said,(m.chat||[]).filter(l=>!l.own).map(l=>l.speaker));
    const lines=(m.chat||[]).slice(-12).map(l=>`- ${l.own?"you":l.speaker} said: ${l.text.replace(/\s+/g," ").slice(0,140)}`).join("\n");
    out+=`\n${m.speaker} wants to know something from the chat, and isn't accusing you of anything.`+(lines?` This is who said what:\n${lines}\n`:" ")+
      (missing?`Nothing from ${missing} is in there, so you don't know: say you didn't see ${missing} say anything. Don't guess a time, a place or a quote.`:
      "Find it there and answer with the name or the thing they're asking for, using names instead of he or she, and adding no details that aren't there. If it isn't there, say you missed it.");
  }
  if(!m.readIt&&opinionOnNew(m.said,botName))out+="\nYou haven't looked at it yet, so you don't know what's in it.";
  if(asksForAction(m.said))out+="\nThey asked you to do it, so do it yourself right now and give the actual result. Don't tell them how to do it."+(/\b(?:summar\w*|history|words?|explain\w*|story|rundown)\b/i.test(m.said)?" Tell it in your own everyday words, the way you'd tell a friend out loud, not like an article.":"");
  let asked=m.said;
  if(swapsPart(m.said)){
    const before=(m.chat||[]).filter(l=>!l.own&&l.speaker===m.speaker&&!swapsPart(l.text)).at(-1);
    const whole=before&&swappedQuestion(before.text,m.said);
    asked=whole||before?.text||m.said;
    if(whole)out+=`\nIn full, they're asking you: "${whole.slice(0,240)}". Answer that question.`;
    else if(before)out+=`\nThey asked you this just before: "${before.text.replace(/\s+/g," ").slice(0,200)}". Now they want the same thing again with one part changed to what they just named. Answer that whole new question, the way you'd answer the first one.`;
  }
  if(asksAdvice(asked))out+=`\nFor this reply: ${at(ADVICE_ANGLES,random)}. Keep it about what they asked, in one short line.`;
  else if(asked!==m.said)out+=`\nFor this reply: ${at(PICK_ANGLES,random)}.`;
  out+=drawn(m.said);
  out+=referenceNote(m.said,botName,random);
  if(!weirdMessage(m.said))out+=cueNote(m.said,m.replyingTo?.speaker===botName?m.replyingTo.said:m.afterHers?(m.chat||[]).at(-1)?.text||"":"",random);
  if(words.length)out+=`\nIn their message, ${words.join(", ")}.`;
  return out;
}

// ---- Variety. Her model gives nearly the same reply to the same message every time, however random
// its settings, so each casual reply gets one way of responding, picked at random. ----

const SERIOUS=/\b(?:passed\s+away|funeral|suicid\w*|kill\s+myself|self[- ]?harm|want\s+to\s+die|cancer|miscarr\w*|in\s+the\s+(?:hospital|er|icu)|panic\s+attack|broke\s+up\s+with\s+me|got\s+(?:fired|laid\s+off|evicted)|(?:feel(?:ing)?|felt)\s+(?:so\s+|really\s+|just\s+)*(?:alone|lonely|empty|hopeless|worthless|numb|like\s+shit)|(?:been|keep|can'?t\s+stop)\s+crying|(?:really|actually|so)\s+(?:bad|hard|rough)\s+(?:day|week|night)|(?:day|today|week)\s+(?:was|has\s+been|is)\s+(?:actually\s+|really\s+|so\s+)*(?:bad|awful|horrible|terrible|rough|hard)|don'?t\s+(?:wanna|want\s+to)\s+talk\s+to\s+any(?:one|body)|having\s+a\s+(?:really\s+)?(?:hard|rough|bad)\s+time|(?:really|still)\s+miss\s+(?:him|her|them|my))\b|\b(?:dog|cat|pet|mom|dad|mother|father|grandma|grandpa|nana|abuela|abuelo|brother|sister|uncle|aunt|cousin|friend)\s+(?:just\s+)?(?:died|is\s+dying|is\s+dead)\b/i;
export function seriousMessage(text:string):boolean{return SERIOUS.test(text)}
const STATEMENT_ANGLES=[
  "ask one blunt, specific question about it",
  "push back on it a little",
  "exaggerate it into something absurd",
  "tease them about one specific detail of it",
  "guess what actually happened or why, specifically",
  "answer in two to four words",
  "give a plain honest reaction with no joke at all",
  "act like this is the least surprising news you've ever heard"
];
// Nothing that invites an extra line: "add what you'd do" got "i'd nuke the whole thing" on a war question.
const QUESTION_ANGLES=["answer, then one blunt reason","answer in under five words","answer with total confidence and stop there"];
/** Asking about her own taste: how she says it can vary, but the answer should stay the same. */
export function asksHerTaste(text:string):boolean{
  return /\b(?:ur|your|u|you|asa'?s)\b.{0,12}\bfav(?:ou?rite)?s?\b|\bdo\s+(?:u|you)\s+(?:like|prefer|hate|love)\b/i.test(text);
}
const PICK_ANGLES=["pick something specific and a bit unexpected, not the first thing that comes to mind","pick something oddly specific and commit to it","answer, then one blunt reason","roast them for needing to ask, then answer"];
const AGREED_ANGLES=["act like of course you were right","add one more reason that backs up what you said","agree back in two to four words","act surprised they finally get it"];
const GREETING=/^(?:(?:hey|hi|hello|yo+|sup|wsg|wsp|wyd|gm|gn|asa|bro|whats?'?s?\s+(?:good|up|poppin\w*|new)|what's\s+(?:good|up|new)|how\s+(?:are|r)\s+(?:you|u)|hows?\s+it\s+going|how's\s+it\s+going|good\s+(?:morning|night))[\s,!.?]*)+$/i;
const GREETING_ANGLES=[
  "act suspicious, like they only show up when they want something",
  "skip the small talk and ask what they want",
  "tease them about finally showing up",
  "skip how you're doing and ask about something they've been playing or doing lately",
  "greet them back in two or three words, nothing about yourself",
  "act like they interrupted you"
];
// Comfort can sound different each time too. The gravest things get no variation: plain is right there.
const GRAVE=/\b(?:passed\s+away|died|dead|dying|die|death|funeral|suicid\w*|kill\s+(?:myself|me)|self[- ]?harm|cancer|miscarr\w*|hospital|er|icu|panic\s+attack)\b/i;
const KIND_ANGLES=["say plainly that it's rough, and that's it","ask one gentle question about it","tell them it's fine to not be okay right now","offer to listen or to take their mind off it, their pick","say you're on their side","tell them something small and kind that could help tonight"];
/** One random way of responding to a casual message, or plain kindness when it's serious. */
export function casualAngle(said:string, random=Math.random(), agreeing=false):string{
  if(seriousMessage(said))return "\nThis sounds serious. Drop the jokes and be genuinely kind, in one or two plain lines, without using their name. Don't describe who or what they lost or where they are now: you never knew them. Be there for the person talking to you."+
    (GRAVE.test(said)?"":" For this reply: "+at(KIND_ANGLES,random)+".");
  if(agreeing&&agreesWithHer(said))return "\nFor this reply: "+at(AGREED_ANGLES,random)+".";
  if(GREETING.test(said.trim()))return "\nThey're just saying hi. For this reply: "+at(GREETING_ANGLES,random)+". Don't say what you're up to.";
  if(asksHerTaste(said))return "\nFor this reply: give your honest pick, the first one that comes to mind, with one blunt reason.";
  const t=said.trim().toLowerCase().replace(/^(?:hey|yo|asa|bro|so)[,\s]+/g,"");
  const open=/\bwhat should\b|\bfavou?rite\b|\brecommend\b|\bwhich\b|\bwhat (?:do|would) (?:u|you)\b/.test(t);
  const question=/\?\s*$/.test(t)||/^(?:what|who|why|how|when|where|is|are|do|does|did|can|should|would|will|whats|what's)\b/.test(t);
  return "\nFor this reply: "+at(open?PICK_ANGLES:question?QUESTION_ANGLES:STATEMENT_ANGLES,random)+". Keep it fitting what they said, don't open with a stock phrase, and don't bring up anything they did before unless it's in the chat.";
}
/** True when a reply is the same as one of her recent ones, or opens with the same three words. */
/** `older`: lines from further back, where only the very same line counts. */
export function soundsRepeated(reply:string, recent:string[], older:string[]=[]):boolean{
  const key=sameKey(reply);
  if(!key)return false;
  const opener=(k:string)=>k.split(" ").slice(0,3).join(" ");
  const long=key.split(" ").length>3;
  if(key.includes(" ")&&older.some(r=>sameKey(r)===key))return true;
  return recent.some(r=>{const k=sameKey(r);return k===key||(long&&k.split(" ").length>3&&opener(k)===opener(key))});
}

export interface PersonFacts{name:string;said:string[];notes:string[]}
/**
 * For "who's the..." questions: what's really known about each person, in random order, because she
 * picked the first name on a fixed list every time. Without this she made up stories about friends.
 */
export function peopleFacts(people:PersonFacts[], random:()=>number=Math.random, question=""):string{
  const order=people.map(p=>({p,r:random()})).sort((a,b)=>a.r-b.r).map(x=>x.p);
  if(!order.length)return "";
  const typed=(n:string)=>{const plain=n.normalize("NFD").replace(/[\u0300-\u036f]/g,"");return plain!==n?`${n} (type it as ${plain.toLowerCase()})`:n};
  // Anyone fits "least favorite", and left to choose she picks the same person for the same reason every time.
  const known=order.filter(p=>p.said.length||p.notes.length), lean=/\b(?:least|most)?\s*favou?rite\b/i.test(question)?known[0]:undefined;
  const lines=order.map(p=>{
    const facts=[...p.said.slice(-4).map(t=>`said "${t.replace(/\s+/g," ").slice(0,120)}"`),...p.notes.slice(0,4)];
    return `- ${typed(p.name)}: ${facts.length?facts.join("; "):"nothing known"}`;
  });
  return "\nPeople in this chat, and everything you know about them:\n"+lines.join("\n")+
    "\nPick one of them by name. Your reason must come from what's listed for that person: nothing else ever happened. If nothing listed fits the question, just say the name and be smug about it, with no reason. You don't know who is a he or a she, so use names. "+(lean?`This time it's ${lean.name}. `:"")+"Say it "+at(NAMING_ANGLES,random())+".";
}
const SMALL_WORDS=new Set(("a an and are as at be because been being but by did do does doing for from get gets getting got had has have how i if in into is it its just like made make makes me my no not of off on " +
  "or out over so still than that the their them then there they theyre this those though to too up us was we were what when who why will with would yo you your always never actually really even only ever every one some any all " +
  "for sure definitely obviously easily probably way more most least than thing things guy person everyone nobody anyone here chat server").split(" "));
const contentWords=(t:string)=>t.normalize("NFD").replace(/[\u0300-\u036f'’]/g,"").toLowerCase().replace(/\bfour(?:th)?\b/g,"4").replace(/\b(\d+)(?:st|nd|rd|th)\b/g,"$1")
  .match(/[a-z0-9]+/g)?.filter(w=>(w.length>2||/\d/.test(w))&&!SMALL_WORDS.has(w))||[];
/** "falling" and "fell" aside, words match when they share their first four letters. */
const sameWord=(x:string,y:string)=>x===y||(x.length>3&&y.length>3&&x.slice(0,4)===y.slice(0,4));
/**
 * Whether her reason for picking someone is made up: it claims something (2+ real words), but hardly
 * any of it comes from what that person said, what her notes say, or the question. A word check,
 * because the model asked to judge this rejected word-for-word quotes.
 */
export function inventedReason(reply:string, people:PersonFacts[], question:string):boolean{
  // Saying she doesn't know isn't a claim.
  if(/\b(?:no (?:idea|clue)|idk|don'?t know|dunno|not sure|never (?:tell|told|say|said|mention)|haven'?t (?:heard|seen)|couldn'?t tell|ask (?:them|him|her))\b/i.test(reply.replace(/’/g,"'")))return false;
  const names=new Set(people.flatMap(p=>contentWords(p.name)));
  const asked=contentWords(question);
  const claim=[...new Set(contentWords(reply))].filter(w=>!names.has(w)&&!asked.some(q=>sameWord(q,w)));
  if(claim.length<2)return false; // "too quiet", "for sure they're both"
  const plain=contentWords(reply);
  const about=people.filter(p=>contentWords(p.name).some(w=>plain.includes(w)));
  const facts=(about.length?about:people).flatMap(p=>[...p.said,...p.notes]).flatMap(contentWords);
  const known=claim.filter(w=>facts.some(f=>sameWord(f,w))).length;
  return known===0||(known<2&&known/claim.length<0.34);
}
/** True when the reply is just someone's name. */
export function isOnlyName(reply:string, names:string[]):boolean{
  const plain=(t:string)=>t.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
  return names.some(n=>plain(n)===plain(reply));
}
/** The friend a message is about, if it names one ("any news about juno"). Never someone to search the web for. */
export function friendMentioned(text:string, names:string[]):string|null{
  const plain=(t:string)=>" "+t.normalize("NFD").replace(/[\u0300-\u036f'’]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim()+" ";
  const said=plain(text).replace(/(\w{3,})s /g,"$1s $1 "); // "junos job" names juno
  for(const n of names){
    const full=plain(n), short=full.replace(/ \d+ $/," ");
    if(short.trim().length>=3&&(said.includes(full)||said.includes(short)))return n;
  }
  return null;
}
/** Asking what a friend is like or up to: "what does dizzy do for fun", "any news about juno", "what do u know about me". */
/** Made-up fun about someone ("describe kev's dream girl"): it's about what they're like, so nothing they own or play belongs in it. */
export function funAboutSomeone(text:string):boolean{
  return /\b(?:(?:dream|ideal|perfect)\s+(?:girl|guy|boy|man|woman|gf|bf|girlfriend|boyfriend|wife|husband|partner|date|person|match)|soul\s?mate|spirit\s+animal|(?:love|dating)\s+life|dating\s+profile|tinder(?:\s+bio)?|red\s+flags?|villain\s+(?:arc|origin)|(?:in|from)\s+(?:a|another|their)\s+past\s+life|(?:'?s|his|her|their)\s+(?:type|aura)|if\s+@?[\p{L}\p{N}_ ]{2,30}\s+(?:was|were)\s+an?)\b/iu.test(text);
}
/** Something to build it on: knowing next to nothing about them, she kept coming back to the same two pictures. */
const FUN_TOPICS=["sleep","bad weather","an old car","a pet","a grocery store","a group project","a road trip","a board game","a haunted house","laundry","a wedding","karaoke","an elevator","a library","a parking lot","a museum","camping","a houseplant","a phone battery","a yard sale"];
export const funNote=(random=Math.random(),topic=Math.random())=>"\nIt's a made-up fun question about a friend. Give one funny picture that suits what they're like ("+at(FUN_ANGLES,random)+"), set around "+at(FUN_TOPICS,topic)+", in one short line, and stop after that one idea: never tack on a second thing. Leave out what they own, buy, build or play, and never go by their name or where they might be from.";
export function asksAboutFriend(text:string, names:string[], speaker:string):string|null{
  if(funAboutSomeone(text)||/\b(?:mean|means|meant)\b/i.test(text))return null; // not something to look up
  if(!/\bwhat(?:'?s|\s+(?:does|is|has|are|did|do))\b|\bany\s+(?:news|updates?)\b|\btell\s+me\s+about\b|\bwho\s+is\b|\bwhere(?:'?s|(?:\s+(?:tf|the\s+(?:hell|fuck)))?\s+(?:is|does|has))\b|\bhow(?:'?s|\s+(?:is|has))\b/i.test(text))return null;
  if(/\b(?:know|remember|think)\s+(?:about|of)\s+me\b|\babout\s+me\b|\bwhat\s+do\s+i\s+(?:like|play|main)\b/i.test(text))return speaker;
  return friendMentioned(text,names.filter(n=>n!==speaker));
}
export function friendFacts(p:PersonFacts, asker:string):string{
  const facts=[...p.notes.slice(0,8),...p.said.slice(-5).map(t=>`said "${t.replace(/\s+/g," ").slice(0,120)}"`)];
  const who=p.name===asker?`${p.name} (they're asking about themselves, so say you)`:p.name;
  return facts.length?`\nThis is everything you know about ${who}: ${facts.join("; ")}. Answer from that only. If it doesn't answer the question, say you don't know.`:
    `\n${p.name===asker?`${p.name} is asking about themselves`:`${p.name} is a friend from this server`}, but you haven't heard anything about that. Say so in your own way, like a friend who's out of the loop. Don't guess what they do, like or said.`;
}
const NO_CLUE=["no clue, ask them","idk {name} never tells me anything","couldn't tell you, {name} keeps me in the dark","haven't heard a thing about {name}","no idea, go bother {name} about it",
  "nothing new from {name} that i know of","you'd have to ask {name}","if {name} has news they didn't tell me"];
/** What she says about a friend when she has nothing. Her model said "juno who? never heard of them". */
export function noClue(friend:string, recent:string[], random=Math.random()):string{
  const plain=friend.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+\d+$/,"");
  return at(unused(NO_CLUE.map(l=>l.replace("{name}",plain)),recent,l=>l),random);
}
const SELF_CLUELESS=["not much yet, you gotta talk more","barely anything, you're mysterious like that","nothing juicy yet","still figuring you out"];
export function knowsNothingOfYou(recent:string[], random=Math.random()):string{return at(unused(SELF_CLUELESS,recent,l=>l),random)}
const GENDERED=/\b(?:he|she|his|her|hers|him|he'?s|she'?s)\b/i;
/** She called someone he or she when nothing in the chat said so. */
export function guessesGender(reply:string, context:string):boolean{
  return GENDERED.test(reply.replace(/’/g,"'"))&&!GENDERED.test(context.replace(/’/g,"'"));
}
/** Asks for the same line with "they": rewriting keeps the joke, where a new try usually lost it. */
/** "Ramón said his car broke" came back as "they said their car broke": puts the name back. */
export function keepName(before:string, after:string, names:string[]):string{
  const low=(t:string)=>t.toLowerCase();
  const lost=names.filter(n=>n&&low(before).includes(low(n))).sort((a,b)=>low(before).indexOf(low(a))-low(before).indexOf(low(b)));
  if(!lost.length||lost.some(n=>low(after).includes(low(n))))return after;
  // "tito's dream girl" came back as "they're dream girl": that was his name with an 's, not "is".
  const owned=low(before).replace(/’/g,"'").split(low(lost[0]!)+"'s ")[1]?.match(/^[\p{L}\p{N}]+/u)?.[0];
  if(owned){
    const fixed=after.replace(new RegExp("\\b(?:they['’]re|their|theirs|they['’]s)\\s+(?="+owned+"\\b)","i"),lost[0]+"'s ");
    if(fixed!==after)return fixed;
  }
  const is:Record<string,string>={"'re":" is","’re":" is"," are":" is"," were":" was"," have":" has"," do":" does"};
  return after.replace(/\bthey(['’]re| are| were| have| do)?\b/i,(_m,verb?:string)=>lost[0]+(verb?is[verb.toLowerCase()]??verb:""));
}
/** A row of tags ("@Sunny @Rusty") when nobody asked her to tag anyone: mostly made-up people. */
export function tagsPeople(reply:string, said:string):boolean{
  return (reply.match(/(?:^|\s)@[\p{L}\d_]/gu)||[]).length>1&&!/@|\b(?:tag|ping)\b/i.test(said);
}
export const THEY_PROMPT="Change he, she, him, her, his and hers in this line to they, them and their, and fix the verbs to match (she's -> they're, he has -> they have). Change nothing else: same words, same casual lowercase. Reply with the line only.";
/** "she's got" comes back as "they're got" now and then. */
export function fixThey(text:string):string{
  return text.replace(/\bthey['’]re (got|been|had|gone|done|made|said|never been)\b/gi,"they've $1");
}
/** Her model is Chinese and sometimes drops a character into an English line ("ever try剪ing it"). */
export function strayScript(reply:string, context:string):boolean{
  const foreign=/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
  return foreign.test(reply)&&!foreign.test(context);
}
/** "kev dizzy has the fire trick": she sometimes starts with who asked, then gives her pick. */
export function dropAskerName(reply:string, asker:string, others:string[]):string{
  const plain=(t:string)=>t.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  if(!plain(reply).startsWith(plain(asker)))return reply;
  const rest=reply.slice(asker.length).replace(/^[\s,:.]+/,"");
  return others.some(o=>o!==asker&&plain(rest).startsWith(plain(o).split(" ")[0]!))?rest:reply;
}
const NO_REASON=["easily","and it's not close","no further questions","without a doubt","and everyone knows it","next question","obviously","don't make me explain it"];
/** When she can't answer without making something up: the name, and nothing to back it up. */
export function nameOnly(reply:string, names:string[], random=Math.random()):string{
  const plain=(t:string)=>t.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
  const said=names.find(n=>plain(reply).includes(plain(n).split(" ")[0]!));
  return `${plain(said??at(names,random))}, ${at(NO_REASON,random)}`;
}
/** An opener with more coming: "asa", "yo asa", "asa i got a question". */
export function moreComing(text:string, botName:string):boolean{
  const rest=text.toLowerCase().replace(new RegExp("\\b"+botName.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"\\b","g")," ").replace(/[^\p{L}\p{N}'.:, ]+/gu," ").trim();
  return !rest.replace(/[^\p{L}\p{N}]/gu,"")||/(?:\.\.\.|[:,])$/.test(rest)||
    /^(?:yo+|hey+|hi+|ok(?:ay)?|so|listen|wait|bro|dude|guess what|quick question|question|(?:yo |ok |so )?i (?:got|have) (?:a|1|one|another) (?:quick )?question|can i ask (?:u|you) something)[\s.,!]*$/.test(rest);
}

/**
 * Drops an "@name" or "name:" she sometimes puts in front of a reply. A plain name stays, because
 * it's usually the answer ("dizzy, she's on her 4th energy drink") or who the sentence is about.
 */
export function stripLeadingAddress(reply:string, names:string[]):string{
  const t=reply.trim();
  for(const n of names.filter(Boolean).sort((a,b)=>b.length-a.length)){
    const esc=n.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
    const next=t.replace(new RegExp("^(?:@"+esc+"\\s*[,:]?|"+esc+"\\s*:|"+esc+"\\s*,(?=\\s+(?:you|u|no|i|ur|why|what)\\b))\\s+","i"),"");
    if(next!==t&&next.trim())return next;
  }
  return t;
}

/**
 * Of the last few messages (oldest first), the one a bare tag most likely wants answered:
 * the newest question or request, else the newest message. -1 when there are none.
 */
export function pickOpenQuestion(texts:string[]):number{
  for(let i=texts.length-1;i>=0;i--){
    if(/\?|\b(?:who|what|which|why|how|tell\s+me|rate|rank|pick|should|would\s+you|do\s+you|is\s+it)\b/i.test(texts[i]))return i;
  }
  return texts.length-1;
}

/** People or bots @tagged in a message's text, other than her ("<@123>" or "<@!123>"). */
export function otherTags(content:string, botId:string):string[]{
  return [...new Set([...content.matchAll(/<@!?(\d+)>/g)].map(m=>m[1]).filter(id=>id!==botId))];
}

/**
 * Whether she may answer another bot now. At most `max` answers per channel in 10 minutes and
 * 20 seconds apart, so two bots can never keep replying to each other.
 */
export function botMayReply(times:number[], now:number, max=3):boolean{
  const recent=times.filter(t=>now-t<600_000);
  return recent.length<max&&(!recent.length||now-recent[recent.length-1]>=20_000);
}

// "so is that a yes or no", "wait why", "u sure?": a push-back on what was just said.
const FOLLOW_UP=/^(?:so|but|wait|why|how|what|wdym|huh|explain|elaborate|really|fr|for\s+real|u\s+sure|you\s+sure|is\s+that|are\s+you|r\s+u|then)\b|\?\s*$|\byes\s+or\s+no\b/i;

/**
 * True when a message, without tagging her, follows up on her last answer: it is the very next
 * message in the channel after hers, sent within 90 seconds, and reads like a question about it.
 */
export function followsUpBot(m:{text:string;prevIsBot:boolean;msSincePrev:number}):boolean{
  const t=m.text.trim();
  return m.prevIsBot&&m.msSincePrev<=90_000&&t.length>0&&t.length<=160&&FOLLOW_UP.test(t);
}

/**
 * People text in short bursts. Split a reply into up to 3 messages at its line breaks,
 * but keep lists, code and long paragraphs together.
 */
export function splitIntoBursts(text:string):string[]{
  const t=text.trim();
  if(!t)return [];
  if(/```/.test(t)||/^\s*(?:[-*•]|\d+[.)])\s/m.test(t))return [t];
  const lines=t.split(/\n+/).map(l=>l.trim()).filter(Boolean);
  if(lines.length<2||lines.some(l=>l.length>200))return [t];
  return lines.length<=3?lines:[lines[0],lines[1],lines.slice(2).join("\n")];
}

/** How long to keep "typing" before sending, minus the time already spent generating. Follow-up bursts are quicker. */
export function typingDelayMs(text:string, elapsedMs:number, followUp=false):number{
  const wanted=followUp?Math.min(3500,600+25*text.length):Math.min(5000,1200+35*text.length);
  return Math.max(0,Math.round(wanted-elapsedMs));
}

/**
 * Whether Asa jumps into a conversation nobody asked her into. Only in an active chat (2+ recent
 * messages), only on a real message that isn't a reply to someone else, never within the cooldown
 * of her last message, and then at `rate` odds (3x for questions to the group).
 */
export function shouldChimeIn(o:{text:string;replyToSomeoneElse:boolean;msSinceBotSpoke:number;recentHumanMessages:number;rate:number;random:number;cooldownMs?:number}):boolean{
  if(!(o.rate>0)||o.replyToSomeoneElse||o.recentHumanMessages<2)return false;
  if(o.msSinceBotSpoke<(o.cooldownMs??900_000))return false;
  if(o.text.trim().split(/\s+/).length<3)return false;
  const toGroup=/\?\s*$|\b(?:anyone|any1|anybody|who(?:'s|s)?|y'?all|you guys|u guys|thoughts|should i)\b/i.test(o.text);
  return o.random<Math.min(1,o.rate*(toGroup?3:1));
}

/** A question to the whole group gets an answer, not a comment on the question. */
export function groupQuestion(text:string):boolean{
  return /\?\s*$|^(?:\W*(?:yo|ok|so|bro)\W+)?(?:what|which|who|where|when|how|should|best|worst|favou?rite)\b/i.test(text.trim())&&!/\b(?:u|you|ur)\b(?!\s+(?:guys|all))/i.test(text);
}

/** The model's way of saying it has nothing worth adding to a chat it wasn't asked into. */
export function isSkip(reply:string):boolean{
  return /^\s*skip\W*$/i.test(reply);
}

/** The private /help text. Owner-only commands are listed only for the server owner. */
export function helpText(botName:string, opts:{owner?:boolean; voiceBridge?:boolean}={}):string{
  const n=botName;
  const lines=[
    `**How to talk to ${n}**`,
    `- Tag @${n}, reply to one of her messages, or just say her name. \"not you ${n}\" keeps her out of it.`,
    "- DM her for a one-on-one chat. Voice notes and pictures work too.",
    "- Ask for a picture or meme in plain words (\"draw a frog in a hoodie\"), or send a picture and ask her to restyle it.",
    "- Tell her \"remember that ...\" and she'll keep it in mind.",
    "- \"remind me at 8 to queue\", \"in 20 min\", \"every monday at 9\". Ask \"what are my reminders\" or tell her to cancel one. In another time zone? Tell her \"my time zone is pacific\".",
    "- Tell her your birthday in the server and she'll post something that day.",
    "",
    "**Commands**",
    "`/imagine` make a picture, or restyle one you attach",
    "`/wrapped` a recap of the chat: last month, this month, this year, or a past year",
    "`/whosaid` guess who wrote a real line from the chat (`action:Leaderboard` for scores)",
    "`/birthday` set or remove your birthday, or see everyone's",
    "`/patches` a post when a game gets a new patch (needs Manage Server)",
    "`/memory` see, add or delete what she remembers",
    "`/profile` see what she's picked up about you, delete any of it, or opt out",
    "`/style` her chat style, and `Opt out` if you don't want her learning from your messages",
    ...(opts.voiceBridge?[]:["`/join` and `/leave` bring her into your voice channel or kick her out","`/voice` and `/mode` change her voice and how much she talks in calls"]),
    "`/ask` have her say something out loud in the call",
    "`/model` see or switch the AI model she runs on",
    "`/status` what she's doing right now",
    ...(opts.owner?["`/server` home server status: disks, parity, containers and RAM (only you see this one)"]:[])
  ];
  return lines.join("\n");
}

/**
 * How likely she is to consider joining in after people react: more reactors, more likely.
 * With the default rate 0.6: 1 reactor 45%, 2 reactors 60%, 3 or more 75%.
 */
export function joinReactionChance(reactors:number, rate=0.6):number{
  if(!(rate>0)||reactors<1)return 0;
  return Math.min(0.95,rate*(0.5+0.25*Math.min(reactors,3)));
}

/** Her pick from the model's answer: one of `options` (the emoji as written), or null for none. */
export function parseReactionChoice(answer:string, options:string[]):string|null{
  const text=answer.trim();
  if(!text||/^\W*(?:none|no|skip|nah|pass)\b/i.test(text))return null;
  // Longest first, so a custom emoji's full <:name:id> wins over any shorter overlap.
  for(const o of [...options].sort((a,b)=>b.length-a.length))if(text.includes(o))return o;
  return null;
}

