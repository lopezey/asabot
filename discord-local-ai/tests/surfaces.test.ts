import { test } from "node:test";
import assert from "node:assert/strict";
import { keepName, withoutTheLost, dodgesRequest, systemPrompt, ANSWER_RULES, textSystemPrompt } from "../src/policy.ts";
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
  assert.equal(withoutTheLost("i'm so sorry. she's in a better place now."), "i'm so sorry.");
  assert.equal(withoutTheLost("she was a good one"), "i'm so sorry");
  assert.equal(withoutTheLost("i'm really sorry. i'm here if you want to talk."), "i'm really sorry. i'm here if you want to talk.");
  const model = fakeModel([["i'm so sorry.", "she's with god now."]]);
  assert.equal(await spoken(turn("my grandma passed away last night"), model), "i'm so sorry.");
  assert.equal(await spoken(turn("my grandma passed away last night"), fakeModel([["she's in a better place now."]])), "i'm so sorry");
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
