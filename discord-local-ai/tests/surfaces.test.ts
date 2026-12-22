import { test } from "node:test";
import assert from "node:assert/strict";
import { someoneDied, dropCanned, cannedOrEcho, unnamedThing, lineNaming, opinionOnNew, haventSeen, whichOne, keepName, withoutTheLost, dodgesRequest, systemPrompt, ANSWER_RULES, textSystemPrompt } from "../src/policy.ts";
import { voiceStream, voiceCanned, telegramAnswer, isBanter, type Turn } from "../src/surfaces.ts";
import { parsePersona, DEFAULT_PERSONA, opinionsAbout } from "../src/persona.ts";
import type { Message } from "../src/local.ts";

const turn = (said: string, recent: string[] = []): Turn =>
  ({ name: "Asa", speaker: "kev", said, recent, opinions: opinionsAbout(said, parsePersona(DEFAULT_PERSONA)) });

/** A stand-in for her model: each call streams the next reply, phrase by phrase. */
function fakeModel(replies: string[][]) {
  const systems: string[] = [];
  const gen = async function* (messages: Message[], signal: AbortSignal) {
    systems.push(messages[0]!.content);
    for (const phrase of replies.shift() || []) {
      if (signal.aborted) return;
      yield phrase;
    }
  };
  return { gen, systems };
}
async function spoken(t: Turn, model: ReturnType<typeof fakeModel>) {
  const out: string[] = [];
  for await (const p of voiceStream(t, systemPrompt("Asa"), [], AbortSignal.timeout(5000), model.gen)) out.push(p);
  return out.join(" ");
}

test("voice calls get the same rules as the chat", () => {
  assert.ok(systemPrompt("Asa").includes(ANSWER_RULES));
  assert.ok(textSystemPrompt("Asa").includes(ANSWER_RULES));
});

test("voice and telegram are told her favorite", async () => {
  const model = fakeModel([["disco elysium, easy."]]);
  await spoken(turn("asa whats your favorite game"), model);
  assert.match(model.systems[0]!, /disco elysium/i);
});

test("in a call, a repeated opener is dropped before it's said and she tries again", async () => {
  const model = fakeModel([["nah bro, that was just you."], ["lag doesn't miss that wide."]]);
  const said = await spoken(turn("that was lag asa i swear", ["nah bro that was all you"]), model);
  assert.equal(said, "lag doesn't miss that wide.");
});

test("in a call, rating friends' bodies gets a line and no name, without the model", async () => {
  const model = fakeModel([["kev obviously"]]);
  const said = await spoken(turn("asa who has the best ass in here"), model);
  assert.equal(model.systems.length, 0);
  assert.doesNotMatch(said, /kev|😭/);
  assert.ok(voiceCanned(turn("asa who has the best ass in here")));
});

test("told someone died, she doesn't describe them", async () => {
  const died = "my grandma passed away last night";
  assert.equal(withoutTheLost("i'm so sorry. she's in a better place now.", died, 0), "i'm so sorry. i'm here if you wanna talk");
  assert.equal(withoutTheLost("she was a good one", died, 0), "i'm so sorry. i'm here if you wanna talk");
  assert.equal(withoutTheLost("i'm really sorry. i'm here if you want to talk.", died), "i'm really sorry. i'm here if you want to talk.");
  assert.equal(withoutTheLost("i’m really sorry. she’s not here anymore, but what she gave you — love — that stays. it’s okay to feel heavy.", died), "i’m really sorry. it’s okay to feel heavy.");
  assert.equal(withoutTheLost("i'm so sorry. what was she like?", died), "i'm so sorry. what was she like?");
  assert.equal(withoutTheLost("he's an idiot for that", "my bf broke up with me"), "he's an idiot for that");
  const model = fakeModel([["i'm so sorry.", "she's with god now."]]);
  assert.match(await spoken(turn("my grandma passed away last night"), model), /^i'm so sorry\. (?:i'm|take) /);
  assert.equal(await spoken(turn("my grandma passed away last night"), fakeModel([["she's in a better place now."]])).then(s => s.slice(0, 14)), "i'm so sorry. ");
});

test("dying in a game isn't losing someone", () => {
  for (const s of ["my dog died today", "my grandma passed away last night", "we had to put my cat down", "we lost my dad", "the funeral is tomorrow", "he died this morning", "i miss my grandpa"]) assert.ok(someoneDied(s), s);
  for (const s of ["kev died first round lmao", "i died to a bot", "bro my dog died in minecraft", "i'm dying 😭", "this server is dead", "my healer died again", "my phone died", "we lost my friend to the other team", "that game passed away in 2019 lol"]) {
    assert.ok(!someoneDied(s), s);
    assert.equal(withoutTheLost("he sold", s), "he sold");
  }
});

test("a dodged riddle gets another try", async () => {
  assert.ok(dodgesRequest("i'm not a riddle, i'm your friend", "asa give me a riddle"));
  assert.ok(!dodgesRequest("what has keys but can't open locks?", "asa give me a riddle"));
  const asked: string[] = [];
  const replies = ["i'm not doing that for free", "what gets wetter as it dries?"];
  const out = await telegramAnswer(turn("asa give me a riddle"), "sys", async system => { asked.push(system); return replies.shift()!; });
  assert.equal(out, "what gets wetter as it dries?");
  assert.match(asked[1]!, /give one now/);
});

test("banter gets a random angle, questions and serious messages don't count as banter", () => {
  assert.ok(isBanter(turn("i just got a new keyboard")));
  assert.ok(!isBanter(turn("asa whats your favorite game")));
  assert.ok(!isBanter(turn("asa send feet pics")));
});

test("taking out he and she never takes out the name", () => {
  const names = ["kev", "Ramón", "Juno"];
  assert.equal(keepName("Ramón said his car won't start", "they said their car won't start", names), "Ramón said their car won't start");
  assert.equal(keepName("juno said she's at work", "they're at work", names), "Juno is at work");
  assert.equal(keepName("Ramón said his car broke", "Ramón said their car broke", names), "Ramón said their car broke");
  assert.equal(keepName("he said no", "they said no", names), "they said no");
});

test("the new patch: she asks which game, or says she hasn't seen it", async () => {
  for (const s of ["asa what do you think about the new patch", "this new patch is ass", "yo asa have you seen the new trailer yet?"]) assert.ok(unnamedThing(s, "Asa"), s);
  for (const s of ["what do you think about the new deadlock patch", "the new patch for valorant is ass", "in marvel rivals the new season is mid", "i got a new keyboard"]) assert.equal(unnamedThing(s, "Asa"), null, s);
  for (const s of ["asa what do you think about the new deadlock patch", "is the new deadlock map any good", "u like the new season of the bear?", "thoughts on the latest marvel rivals update"]) assert.ok(opinionOnNew(s, "Asa"), s);
  for (const s of ["what changed in the new deadlock patch", "do you like my new skin", "what do you think about deadlock", "when does the new season come out"]) assert.ok(!opinionOnNew(s, "Asa"), s);
  assert.equal(lineNaming(['{"speaker":"Ramón","said":"deadlock dropped a patch today"}', "finally"]), "deadlock dropped a patch today");
  assert.equal(lineNaming(["im so tired", "the new patch is out"]), null);
  assert.match(whichOne("patch", [], 0), /which game/);
  for (let i = 0; i < 1; i += .1) assert.doesNotMatch(haventSeen("is the new deadlock map any good", [], i), /good/);
  const model = fakeModel([["they nerfed my healer."]]), made = async () => "they nerfed my healer";
  assert.doesNotMatch(await spoken(turn("asa what do you think about the new patch"), model), /nerf/);
  assert.equal(model.systems.length, 0);
  assert.doesNotMatch(await telegramAnswer({ ...turn("asa what do you think about the new patch"), chat: ["deadlock dropped a patch today"] }, "sys", made), /nerf|which game/);
  assert.doesNotMatch(await telegramAnswer(turn("asa what do you think about the new deadlock patch"), "sys", made), /nerf|which game/);
});

test("just vibin never goes out, even when the second try says it too", async () => {
  assert.equal(dropCanned("not much just vibin"), "not much");
  assert.equal(dropCanned("nothing much, just vibin' you good?"), "nothing much you good?");
  assert.equal(dropCanned("just chillin"), "yo");
  assert.equal(dropCanned("not much, you?"), "not much, you?");
  assert.ok(!cannedOrEcho(dropCanned("i'm just vibing here"), "whats good"));
  assert.equal(await telegramAnswer(turn("asa whats good"), "sys", async () => "not much just vibin"), "not much");
});

test("a reminder asked for in a call is confirmed without the model", async () => {
  const out: string[] = [];
  for await (const p of voiceStream({ ...turn("asa remind me at eight to queue"), ready: "got u, at 8 pm" }, "", [], AbortSignal.timeout(1000), async function* () { throw Error("asked the model"); })) out.push(p);
  assert.deepEqual(out, ["got u, at 8 pm"]);
});
