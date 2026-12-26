import test from "node:test";
import assert from "node:assert/strict";
import { passOn, passedOn, meansHerself, readAsHerself, asMyself, SHE, type PassOn } from "../src/passon.ts";
import { madeUpMessage } from "../src/tidy.ts";
import { asksAboutFriend } from "../src/policy.ts";

const names = ["Andrés", "kev 2026", "Dizzy", "Juno", "Ramón"];
const said = (s: string, random = 0) => { const p = passOn(s, "Asa", names, "Ramón"); return p && p !== "what" ? passedOn(p, "Ramón", random) : p; };
test("asked to remind or tell someone, she says that to them and nothing else", () => {
  assert.equal(said("remind @Andrés to get on"), "andrés, dont forget to get on");
  assert.equal(said("asa remind andres he owes me 20 bucks"), "andrés, ramón says you owe them 20 bucks");
  assert.equal(said("can u tell dizzy to call me"), "dizzy, call ramón");
  assert.equal(said("tell juno her song slaps"), "juno, ramón says your song slaps");
  assert.equal(said("ask @kev 2026 is he coming"), "kev, are you coming");
  assert.equal(said("ask dizzy if the raid is on"), "dizzy, ramón wants to know if the raid is on");
  assert.equal(said("let juno know the raid moved to 9"), "juno, ramón says the raid moved to 9");
  assert.equal(said("remind @Andrés _________"), "what");
  for (const s of ["remind @Dizzy to queue", "tell dizzy the raid is on"]) assert.equal(new Set([0, .3, .5, .7, .95].map(r => said(s, r))).size > 2, true, s);
});
test("what's hers to answer isn't passed on", () => {
  for (const s of ["tell me a joke", "tell dizzy a joke", "remind dizzy who's boss", "you remind me of dizzy", "did u tell dizzy to get on", "tell us about dizzy", "remind me to call juno", "tell ramon to log off", "remind my mom to call"]) assert.equal(passOn(s, "Asa", names, "Ramón"), null, s);
  assert.equal((passOn("tell kevin to stop", "Asa", names, "Ramón") as PassOn | null), null, "kevin isn't kev");
});
test("a message nobody sent is caught, one from the chat isn't", () => {
  assert.ok(madeUpMessage("he still hasn't replied to your “u still” message", "remind dizzy to get on"));
  assert.ok(madeUpMessage("they said \"i'm out\" and left", "where is dizzy"));
  assert.ok(madeUpMessage("probably left u on read", "where is dizzy"));
  assert.ok(!madeUpMessage("they said \"im out\" and left", "dizzy: im out lol"));
  assert.ok(!madeUpMessage("they haven't replied cause they hate u", "why wont dizzy reply to me"));
  for (const s of ["you're not even on", "i never said that", "go to bed"]) assert.ok(!madeUpMessage(s, ""), s);
});
test("\"her\" is Asa only when nobody else can be meant", () => {
  const m = (s: string, o: object = {}) => meansHerself({ said: s, before: [], ...o }, "Asa");
  assert.ok(m("what did u do to her...", { overheard: true }));
  assert.ok(m("ramon what did u do to her", { toHerLine: true }));
  assert.ok(m("is she ok", { toHerLine: true }));
  assert.ok(m("whats wrong with her", { tagged: true }));
  assert.ok(m("claude lobotomized her asa"));
  assert.ok(m("ramon what did you do to asa"));
  assert.ok(!m("asa what did you do to juno"));
  assert.equal(readAsHerself("ramon what did u do to her", "Asa"), "what did they do to you");
  assert.equal(readAsHerself("is she ok", "Asa"), "are you ok");
  assert.equal(readAsHerself("whats wrong with her", "Asa"), "whats wrong with you");
  assert.ok(!m("asa what should he say to her", { before: ["my sister crashed the car"] }));
  assert.ok(!m("is she ok", { toHerLine: true, before: ["my mom is sick"] }));
  assert.ok(!m("do you know her", { toHerLine: true }));
  assert.ok(!m("are you ok", { toHerLine: true }));
});
test("talking about herself, she says i", () => {
  assert.equal(asMyself("she’s just a bot with a will of her own"), "i'm just a bot with a will of my own");
  assert.equal(asMyself("leave her alone, she needs her sleep"), "leave me alone, i need my sleep");
  assert.ok(!SHE.test(asMyself("she never listens and she doesn't care what he did to her")));
});
test("\"where tf is dizzy\" is about dizzy", () => assert.equal(asksAboutFriend("where tf is dizzy", names, "Juno"), "Dizzy"));
