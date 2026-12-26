import test from "node:test";
import assert from "node:assert/strict";
import { afterThinking, answerPrompt, jokePrompt, jokeSetup, maybeJoke, realQuestion, transcript, worthKnowing } from "../src/smart.ts";
import { famousLine } from "../src/lines.ts";
import { cueNote } from "../src/cues.ts";
import { fromPage, maybeGameTip, noTip, parseTopic, sayThis, strategyPage, tipsFrom, wikisFor } from "../src/gametips.ts";
import { timesNote } from "../src/times.ts";
import { deadlockFacts, deadlockLine, readHero, readItem } from "../src/deadlock.ts";
import { comeback, riddle } from "../src/puns.ts";
import type { Turn } from "../src/surfaces.ts";
import { saidLive, spokenPhrases, workedAnswer } from "../src/worked.ts";
import { exactAnswer } from "../src/exact.ts";

test("real questions and problems get the answering prompt, banter and questions about her don't", () => {
  for (const t of ["asa split 87.50 between 4 of us with 20% tip", "asa how do i stop dying to malenia", "asa my pc keeps shutting off when i play games", "asa i put way too much salt in my soup", "asa which one then", "asa movie at 8 or 10? dizzy works til 9", "asa if u pass the person in 2nd place what place are u in", "asa if the raid starts at 9 and takes 2 and a half hours when are we done", "asa what does dizzy mean by that"])
    assert.equal(realQuestion(t, "Asa"), true, t);
  for (const t of ["asa how are u today", "asa ur so annoying", "asa im starving", "asa wyd", "asa do u love me", "who is the tightest pony?", "asa whos the most cooked", "when we start the butlerian jihad, we will put you towards the end of the list", "the movies cut out like 80% of the interesting stuff"])
    assert.equal(realQuestion(t, "Asa"), false, t);
});

test("jokes nobody would write for real are recognized, and pun shapes get checked", () => {
  for (const t of ["asa a skeleton walks into a bar and orders a beer and a mop", "asa what do you call a fish with no eyes", "asa why dont scientists trust atoms"]) assert.equal(jokeSetup(t, "Asa"), true, t);
  for (const t of ["asa i work til 9", "asa im so tired bro", "asa what do you call that thing under a cup", "asa why dont cats like water", "asa why do chickens eat rocks"]) assert.equal(jokeSetup(t, "Asa"), false, t);
  for (const t of ["asa i used to be a banker but i lost interest", "asa i got fired from the calendar factory for taking a day off", "asa im reading a book about anti gravity its impossible to put down"]) assert.equal(maybeJoke(t, "Asa"), true, t);
  for (const t of ["asa i used to love him but he cheated on me", "asa my dog died and i told my mom she cried", "asa im starving"]) assert.equal(maybeJoke(t, "Asa"), false, t);
});

test("her working out is never sent", () => {
  assert.equal(afterThinking("# 87.50 + 20% = 105, over 4\nSAY: 26.25 each"), "26.25 each");
  assert.equal(afterThinking("# ran out of room before"), "");
  assert.equal(afterThinking("26.25 each"), "26.25 each");
  assert.equal(afterThinking('# x\nSAY: "10"'), "10");
});

test("the chat reads in order, with their message last and only once", () => {
  const chat = [{ speaker: "Juno", text: "8 or 10?", own: false }, { speaker: "Asa", text: "idk", own: true }, { speaker: "Dizzy", text: "i work til 9", own: false }];
  assert.equal(transcript(chat, "Juno", "which one then", "Asa"), "Earlier in the chat:\nJuno: 8 or 10?\nAsa: idk\nDizzy: i work til 9\n\nThe last message, the one to answer:\nJuno: which one then");
  assert.equal(transcript(chat, "Dizzy", "i work til 9", "Asa").split("i work til 9").length, 2);
});

test("what changes between messages comes last in the prompt", () => {
  assert.ok(answerPrompt("Asa", "\nEXTRA").endsWith("\nEXTRA"));
  assert.match(jokePrompt("Asa"), /SAY:/);
});

test("famous lines and misread moments are pointed out, ordinary ones aren't", () => {
  assert.match(famousLine("asa i have the high ground"), /Obi-Wan/);
  assert.equal(famousLine("asa i work til 9"), "");
  const cue: [string, string][] = [["asa wow great advice i only lost 40 dollars", ""], ["it was argentina", "france"], ["no its canberra", "sydney"], ["too late", "no"], ["ur actually kinda smart for a toaster", ""], ["asa just hit diamond after 3 years", ""], ["asa we lost but i dropped 40 so its not my fault", ""]];
  for (const [said, hers] of cue) assert.notEqual(cueNote(said, hers, 0), "", said);
  const none: [string, string][] = [["thats cap", "claymore"], ["you were funny before", ""], ["i got gold for my birthday", ""], ["it was good", "eh"], ["its raining", "ok"], ["that is not right", "x"], ["it was argentina", ""], ["ur not funny", ""]];
  for (const [said, hers] of none) assert.equal(cueNote(said, hers, 0), "", said);
  const ways = new Set([0, 0.3, 0.6, 0.9].map(r => cueNote("asa i got hired", "", r)));
  assert.ok(ways.size >= 3);
});

test("she knows the date, and Taiwan's facts only when it comes up", () => {
  const now = new Date("2026-12-23T12:00:00Z");
  assert.match(worthKnowing("Juno: is the ps5 pro worth it", now), /2026-12-23/);
  assert.doesNotMatch(worthKnowing("Juno: is the ps5 pro worth it", now), /Taiwan/);
  assert.match(worthKnowing("Ramón: is taiwan a country", now), /run itself/);
});

test("who can make which time is worked out", () => {
  const note = (...l: string[]) => timesNote(l.map(x => ({ speaker: x.slice(0, 1), text: x.slice(3) })));
  assert.match(note("J: movie at 8 or 10?", "D: i work til 9", "J: asa which one"), /8 is out.*10 works for everyone/);
  assert.match(note("J: movie at 8 or 10? dizzy works til 9"), /8 is out, dizzy isn't free until 9; 10 works/);
  assert.match(note("K: raid at 7 or 9", "R: i gotta leave by 8"), /9 is out.*7 works/);
  assert.match(note("K: 5, 7 or 9", "R: busy til 6:30", "D: gotta go at 8"), /7 works/);
  assert.match(note("K: 6 or 7?", "R: im at work until 8"), /none of them/);
  assert.equal(note("K: 8 or 10?", "R: works for me"), "");
  assert.equal(note("K: should i get 2 or 4 tacos", "D: i work til 9"), "");
  assert.equal(note("K: 11 or 12?", "D: i work til 11"), "");
});

test("game questions are told apart, and only the useful parts of a wiki page are kept", () => {
  assert.ok(maybeGameTip("how do i stop dying to malenia"));
  assert.ok(!maybeGameTip("how do i get burnt rice off a pan"));
  assert.ok(!maybeGameTip("why did rome fall"));
  assert.deepEqual(parseTopic("Elden Ring | Malenia, Blade of Miquella"), ["Elden Ring", "Malenia, Blade of Miquella"]);
  assert.equal(parseTopic("NO"), null);
  assert.deepEqual(wikisFor("Minecraft"), ["https://minecraft.wiki/api.php"]);
  assert.equal(wikisFor("Clash Royale")[0], "https://clashroyale.fandom.com/api.php");
  const tips = tipsFrom(`<h2>Lore</h2><p>${"She was born long ago and slept beneath the great tree for years. "}</p><h2>Boss Fight</h2><p>Dodge her flurry by running away; she is weak to frostbite and staggers easily.</p><script>bad()</script>`, "malenia beat");
  assert.match(tips, /weak to frostbite/);
  assert.doesNotMatch(tips, /born long ago|bad\(\)/);
});

test("with nothing to read she says so, in different ways", () => {
  const first = noTip([], 0);
  assert.notEqual(noTip([first], 0), first);
});

test("Deadlock tips come from the match numbers", () => {
  const pick = (item_id: number, pick_pct: number, winrate_pct: number) => ({ item_id, pick_pct, winrate_pct });
  const heroes = [readHero({ id: 1, name: "Haze", description: { role: "Sprays <b>bullets</b>", playstyle: "Up close." }, popular_items: { early_game: [pick(10, 60, 55), pick(11, 2, 90)], mid_game: [], late_game: [] } }),
    readHero({ id: 2, name: "Lady Geist", description: {}, popular_items: { early_game: [pick(12, 40, 50)] } })];
  const items = [readItem({ id: 10, name: "Rapid Rounds", item_slot_type: "weapon", cost: 800, properties: {} }), readItem({ id: 11, name: "Rare Thing", item_slot_type: "weapon", properties: {} }),
    readItem({ id: 12, name: "Metal Skin", item_slot_type: "vitality", cost: 3200, description: { desc: "Become <span>immune to bullets</span>." }, properties: {} })];
  const matchups = [{ hero_id: 2, enemy_hero_id: 1, wins: 2600, matches_played: 5000 }], say = (q: string) => deadlockLine(q, heroes, items, matchups, () => 0);
  assert.equal(say("how do i counter haze"), "play Lady Geist, they do well against Haze this month. if you're stuck on your hero get Metal Skin for the bullets");
  assert.match(say("who does lady geist counter"), /Lady Geist does well against Haze/);
  assert.match(say("what does metal skin do"), /become immune to bullets\. 3200 souls/);
  assert.equal(say("best map"), "");
  assert.equal(say("is haze fun"), "");
  const facts = deadlockFacts("tips for playing haze", heroes, items, []);
  assert.match(facts, /early: Rapid Rounds/);
  assert.doesNotMatch(facts, /Rare Thing/);
  assert.match(deadlockFacts("how do i play geist", heroes, items, []), /Lady Geist/);
  const misheard = [readHero({ id: 3, name: "Vindicta", description: {} }), readHero({ id: 4, name: "Seven", description: {} })];
  assert.match(deadlockFacts("how do i play vindic2", misheard, items, []), /Vindicta/);
  assert.equal(deadlockFacts("what even is the best way to indicate lanes", misheard, items, []), "");
});

test("a pun gets a different comeback each time, a riddle its punchline", () => {
  const pun = "i used to be a banker but i lost interest", said: string[] = [];
  for (let i = 0; i < 20; i++) said.push(comeback(pun, said));
  assert.equal(new Set(said).size, 20);
  assert.match(comeback(pun, [], () => 0), /withdrawal/);
  for (const waiting of ["what do you call a bear with no teeth", "knock knock", "a horse walks into a bar"]) assert.equal(comeback(waiting, []), "");
  assert.ok(riddle("what do you call a bear with no teeth"));
  assert.ok(!riddle("i used to be a banker but i lost interest"));
  assert.match(jokePrompt("Asa", "what do you call a bear with no teeth"), /only the punchline/);
});

test("spoken answers have no symbols and come a sentence at a time", () => {
  assert.deepEqual(spokenPhrases("each pays $26.25. dig at y=-58!"), ["each pays 26 dollars and 25 cents.", "dig at Y negative 58!"]);
});

test("banter isn't worked out, and a question on a call is", async () => {
  const turn = (said: string): Turn => ({ name: "Asa", speaker: "Juno", said, recent: [], opinions: [] });
  let calls = 0;
  const ask = async () => { calls++; return "# 105 over 4\nSAY: it scatters"; };
  assert.equal(await workedAnswer(turn("Asa, im starving"), [], {}, ask, async () => []), "");
  assert.equal(calls, 0);
  assert.equal(await workedAnswer(turn("Asa. Why is the sky blue"), [], { spoken: true }, ask, async () => []), "it scatters");
});

test("bill splits, tips and percentages are worked out in code", () => {
  assert.match(exactAnswer("Asa, split $87.50 between four of us with a 20% tip."), /\$26\.25/);
  assert.match(exactAnswer("asa split 87.50 between 4 of us with 20 percent tip", ["$26.25 each, $105 with the tip"], () => 0), /\$105 total so \$26\.25/);
  assert.match(exactAnswer("asa whats 18% tip on 64"), /\$11\.52/);
  assert.match(exactAnswer("asa whats 15% of 240?"), /\b36\b/);
  assert.match(exactAnswer("split 100 between 3", [], () => 0), /\$33\.33 each/);
  for (const other of ["split 90 between 3 friends and me", "split 60 between 3 but dizzy only had a coke", "split the fire between us", "20% tip is too much", "asa split us up", "split 40 between 2 with a tip"]) assert.equal(exactAnswer(other), "", other);
});

test("on a call she never says the hidden line, and starts at the first phrase", async () => {
  const say = async (text: string) => { const out: string[] = []; for await (const p of saidLive((async function* () { for (const c of text.match(/.{1,3}/gs)!) yield c; })())) out.push(p); return out; };
  assert.deepEqual(await say("# 87.5 plus 20 percent. over four\nSAY: 26.25 each. pay up"), ["26.25 each.", "pay up"]);
  assert.deepEqual(await say("Sure. it scatters"), ["Sure.", "it scatters"]);
  assert.deepEqual(await say("SAY: [[SEARCH: haze, the hero. deadlock]]"), ["[[SEARCH: haze, the hero. deadlock]]"]);
  assert.deepEqual(await say("# thought about it and never said anything"), []);
});

test("letter swaps are done in code, and never make a word she doesn't say", () => {
  assert.match(exactAnswer("asa replace the b in bat with a c, what word is it"), /\bcat\b/);
  assert.match(exactAnswer("swap the l in lake for an m"), /\bmake\b/);
  assert.equal(exactAnswer("change the d in dog to f. one word reply"), "fog");
  assert.match(exactAnswer("replace the z in bat with a c"), /no z in bat|doesn't have a z/);
  for (const bait of ["replace b in the word bigger with n", "replace the b in bigger with an n", "swap the b in bigge with n", "replace the w in wag with f"]) assert.equal(exactAnswer(bait), "", bait);
});

test("how to beat a boss comes from its strategy page, without when it shows up and what it drops", () => {
  assert.equal(strategyPage('<a href="/wiki/Guide:Making_money">x</a><a href="/wiki/Guide:Eye_of_Cthulhu_strategies">y</a>', "Eye of Cthulhu"), "Guide:Eye of Cthulhu strategies");
  assert.equal(strategyPage('<a href="/wiki/Guide:Plantera_strategies">y</a>', "Eye of Cthulhu"), null);
  const html = "<h2>Summoning</h2><p>It should be found at night when all of the conditions are met by the player.</p><h2>Strategy</h2><p>You should run along two platforms and jump between them to dodge its charges.</p><p>It drops 3 gold coins and ores that are the best way to craft early armor.</p>";
  assert.equal(tipsFrom(html, "eye how do i beat it"), "- You should run along two platforms and jump between them to dodge its charges.");
  assert.match(tipsFrom(html, "eye what does it drop"), /3 gold/);
});

test("a second try at a tip only gets the lines that help", () => {
  const p = sayThis("Boss\n- It lives in a big cave.\n- It was added long ago.\n- You should dodge and jump, it is weak to fire.\n- It looks red.\n- The best armor is needed.", "how do i beat it");
  assert.match(p, /weak to fire/); assert.match(p, /best armor/); assert.doesNotMatch(p, /looks red|added long ago/);
});

test("plain words around what the page says don't get a tip cut, a wrong number still does", () => {
  const page = "- The simplest arena is rows of wooden platforms, 6 tiles at minimum, with Torches to see at night.";
  assert.match(fromPage("build a platform arena at least 6 tiles apart", page, "how do i beat it"), /6 tiles/);
  assert.equal(fromPage("build a platform arena at least 9 tiles apart", page, "how do i beat it"), "");
});
