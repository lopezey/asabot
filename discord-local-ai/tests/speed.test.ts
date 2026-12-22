import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { systemPrompt, tagsPeople, textSystemPrompt } from "../src/policy.ts";
import { telegramSystem, voiceSystem, TELEGRAM_NOTE, type Turn } from "../src/surfaces.ts";

const src = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8");
const turn = (said: string): Turn => ({ name: "Asa", speaker: "kev", said, recent: [], opinions: [] });
/** How much of the two prompts' start is the same: what Ollama doesn't have to read again. */
const shared = (a: string, b: string) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(0, i); };

test("what never changes is at the start of the prompt, so it's only read once", () => {
  const chat = (said: string) => textSystemPrompt("Asa", false, said, " MOOD " + said, " FIXED");
  assert.ok(shared(chat("asa whats good"), chat("im tired")).includes("FIXED"));
  const tg = (said: string) => telegramSystem(turn(said), "MEMORY " + said, " FIXED");
  assert.ok(shared(tg("asa whats good"), tg("im tired")).includes("FIXED" + TELEGRAM_NOTE));
  const call = (said: string) => voiceSystem(turn(said), "MEMORY " + said, " FIXED");
  assert.ok(shared(call("asa whats good"), call("asa send feet pics")).includes("FIXED"));
  assert.ok(systemPrompt("Asa", "", " FIXED").endsWith("FIXED"));
});

test("every call to the chat model says how long to keep it loaded", () => {
  for (const f of ["local.ts", "memory.ts", "comfy.ts"]) {
    const calls = src(f).match(/(?:fetch|checked)\(ollama\s*\+\s*"\/api\/(?:chat|generate)"/g)!.length;
    const kept = src(f).match(/keep_alive:/g)?.length ?? 0;
    // chatReply uses one body for two calls (the picture model, then the chat model).
    assert.ok(kept >= calls - (f === "local.ts" ? 1 : 0), f);
  }
});

test("her rules never show her an @name, and a row of tags gets redone", () => {
  assert.doesNotMatch(textSystemPrompt("Asa", false, "who is the tightest pony?", ""), /@/);
  assert.ok(tagsPeople("@Sunny @PonyLover123 @Nvrlogoff", "who is the tightest pony?"));
  assert.ok(!tagsPeople("@Dizzy rainbow dash", "who is the tightest pony?"));
  assert.ok(!tagsPeople("@Dizzy @kev get on", "asa tag everyone"));
});
