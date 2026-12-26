import test from "node:test";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { QuietTime } from "../src/quiet.ts";
import { firstPart } from "../src/texting.ts";
import { needsWorking, outLoud, wordsForSomeone } from "../src/smart.ts";
import { workedAnswer } from "../src/worked.ts";

test("the first sentence goes out once the next one starts, and never half of something", () => {
  assert.equal(firstPart("inflation is when prices go up over time, so your money buys less."), null);
  assert.equal(firstPart("inflation is when prices go up over time, so your money buys less. like"), "inflation is when prices go up over time, so your money buys less.");
  assert.equal(firstPart("yeah. for sure"), null);
  assert.equal(firstPart("coffee went from $2.50 to $3 and it keeps going"), null);
  assert.equal(firstPart("he should say \"im really sorry this happened to you. are you ok"), null);
  assert.equal(firstPart("here is what you need to buy for the whole thing:\n1. eggs"), null);
  assert.equal(firstPart("dear mom, i wanted to tell you about something. it's", "write me an email to my mom"), null);
  assert.equal(firstPart("[[SEARCH: something long enough to matter here. ok]]"), null);
});

test("what she works out first is never sent, not even in pieces", () => {
  assert.equal(outLoud("# 87.50 + 20% is 105. split by 4"), "");
  assert.equal(outLoud("# 105 / 4\nSAY: $26.25 each"), "$26.25 each");
  assert.equal(firstPart(outLoud("SA")), null);
});

test("she works out sums, times and riddles, and answers picks straight", () => {
  for (const t of ["split 87.50 between 4 of us", "i work til 9 which one", "meet at 7 or 9", "if you pass the person in second place what place are you in", "how many days til christmas", "who is right", "is taiwan a country yes or no"]) assert.ok(needsWorking(t), t);
  for (const t of ["is the ps5 pro worth it", "should i lease or buy a car", "should i learn python or js", "is gta 6 out yet"]) assert.ok(!needsWorking(t), t);
});

test("words for someone who's upset have to be kind", () => {
  assert.match(wordsForSomeone("what should he say to her"), /warm/);
  assert.equal(wordsForSomeone("what should i eat"), "");
});

test("on Telegram the start of a long answer goes out first and isn't sent twice", async () => {
  const early: string[] = [], whole = "it hides your real address from the sites you visit online. it also helps on public wifi.";
  const ask = async (_s: string, _u: string, _h?: number, _m?: number, onText?: (t: string) => void) => { for (let i = 10; i <= whole.length + 9; i += 10) onText?.(whole.slice(0, i)); return whole; };
  const out = await workedAnswer({ name: "Asa", speaker: "kev", said: "what does a vpn actually do", recent: [], opinions: [] }, [], {}, ask, async () => [], part => { early.push(part); return true; });
  assert.deepEqual(early, ["it hides your real address from the sites you visit online"]);
  assert.equal(out, early[0] + "\nit also helps on public wifi");
});

test("saving facts waits for a quiet moment, and starts over when someone needs her", async () => {
  let busy = true, runs = 0, done = 0;
  const quiet = new QuietTime(() => busy, 20);
  const keep = setInterval(() => {}, 5); // its timers don't keep a program open
  quiet.add(async stop => { runs++; await wait(60, undefined, { signal: stop }); done++; });
  await wait(70);
  assert.equal(runs, 0, "not while she's busy");
  busy = false;
  await wait(50);
  assert.equal(runs, 1);
  quiet.interrupt();
  await wait(5);
  assert.equal(done, 0, "stopped");
  await wait(250);
  clearInterval(keep);
  assert.equal(done, 1, "and finished later");
});

test("a question about a tagged friend is hers to answer; one for the friend waits for them", async () => {
  const { friendAnswersFirst } = await import("../src/policy.ts");
  const T = "<@1157>";
  for (const t of [`asa what does ${T} play`, `asa whats ${T} spirit animal`, `asa roast ${T}`, `hey asa who is ${T}`, `asa who would win me or ${T}`, `asa is ${T} cooked`, `asa tell ${T} to get on`, `is ${T} cooked asa`, `asa do you think ${T} can beat <@!42>`, `asa what do you think of ${T}?`])
    assert.equal(friendAnswersFirst(t, "Asa"), false, t);
  for (const t of [`can you call asa the n word ${T}`, `${T} what do you think of asa`, `${T} asa is trash right`, `asa is so dumb right ${T}`, `asa is broken, ${T}`, `asa said that yesterday ${T}`, `ask asa something ${T}`, `asa what about you ${T} <@!42>`, `asa gave ${T} a good one`])
    assert.equal(friendAnswersFirst(t, "Asa"), true, t);
});
