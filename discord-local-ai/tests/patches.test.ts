import { test } from "node:test";
import assert from "node:assert/strict";
import { keepToNotes, offNotes, plainChange, asksAboutPatch, gameGuesses, newestPatch, patchCanned, patchPrompt, relevantPart, surelyPatch, type PatchNotes } from "../src/patches.ts";
import { saysOwnName, soundsRepeated } from "../src/policy.ts";
import { asksWhich, telegramAnswer, type Turn } from "../src/surfaces.ts";

const notes: PatchNotes = { game: "Deadlock", title: "Hotfix", date: "2026-12-20", text: "Hello everyone\nHaunting Shot: Cooldown increased from 2.5s to 3s\nBebop\nSticky Bomb damage increased\nHook range reduced" };
const turn = (said: string, more: Partial<Turn> = {}): Turn => ({ name: "Asa", speaker: "kev", said, recent: [], opinions: [], ...more });

test("a question about a patch is told apart from other updates", () => {
  for (const s of ["what changed in the new deadlock patch", "did they nerf haze in deadlock", "whats new in the tf2 update", "whats in the latest marvel rivals update"]) assert.ok(asksAboutPatch(s), s);
  for (const s of ["any updates on dinner?", "whats the latest update on your job", "did you update your phone", "this patch is ass", "i think they nerfed me fr"]) assert.ok(!asksAboutPatch(s), s);
  assert.ok(surelyPatch("what changed in the latest minecraft update"));
  assert.ok(!surelyPatch("did kev get nerfed lol"));
});

test("the game is what's left once the ordinary words are gone", () => {
  assert.deepEqual(gameGuesses("asa what changed in the new deadlock patch"), ["deadlock"]);
  assert.equal(gameGuesses("did they nerf haze in deadlock")[0], "deadlock");
  assert.deepEqual(gameGuesses("whats new in the tf2 update"), ["team fortress 2"]);
  assert.deepEqual(gameGuesses("what do you think about the new patch"), []);
});

test("the newest patch is picked, and a tiny one brings the one before it", () => {
  const long = "Cooldown increased. ".repeat(40);
  const found = newestPatch("X", [{ title: "Holiday sale", date: 3e8, contents: long }, { title: "Dev Blog: notes", date: 2.9e8, contents: long }, { title: "Minor Update", date: 2.8e8, contents: "[b]Fixed[/b] a crash" }, { title: "Patch 1.2", date: 2.7e8, contents: long }]);
  assert.match(found!.title, /^Minor Update, and before it Patch 1\.2/);
  assert.match(found!.text, /^Fixed a crash/);
  assert.equal(newestPatch("X", [{ title: "Holiday sale", date: 1, contents: long }]), null);
});

test("she's shown the part they asked about, and says so when it isn't there", async () => {
  assert.match(relevantPart(notes, "did they buff bebop in deadlock").text, /^Bebop\nSticky Bomb/);
  assert.deepEqual(relevantPart(notes, "did they nerf haze in deadlock").missing, ["haze"]);
  assert.match(patchCanned(notes, "did they nerf haze in deadlock", 0)!, /haze/);
  assert.equal(patchCanned(notes, "what changed in the new deadlock patch"), null);
  assert.match(patchCanned(null, "what changed in the new minecraft patch", 0)!, /find/);
  assert.equal(patchCanned(null, "did kev get nerfed lol"), null);
  assert.match(asksWhich(turn("what changed in the new patch"))!, /what|which/);
  assert.equal(asksWhich(turn("this patch is ass")), null);
  assert.equal(asksWhich(turn("asa whats good")), null);
  assert.match(patchPrompt(notes, "what changed in the new deadlock patch"), /Haunting Shot/);
  assert.equal(asksWhich(turn("what do you think about the new deadlock patch", { notes })), null);
  assert.match(asksWhich(turn("what do you think about the new deadlock patch", { notes: null }))!, /havent|no clue|good or/);
  const shown: string[] = [];
  await telegramAnswer(turn("what do you think about the new deadlock patch", { notes }), "sys", async s => { shown.push(s); return "haunting shot got slower"; });
  assert.doesNotMatch(shown[0]!, /haven't looked at it/);
});

test("talking about herself by name gets another try", async () => {
  assert.ok(saysOwnName("classic asa energy losing 5 in a row", "Asa"));
  for (const s of ["i'm asa", "my name's asa", "call me asa", "asap", "nah that's cap"]) assert.ok(!saysOwnName(s, "Asa"), s);
  const lines = ["classic asa energy", "5 in a row is crazy"];
  assert.equal(await telegramAnswer(turn("lost 5 ranked games in a row"), "sys", async () => lines.shift()!), "5 in a row is crazy");
});

test("what the notes don't say is dropped from her answer", async () => {
  const dl: PatchNotes = { game: "Deadlock", title: "Hotfix", date: "2026-12-20", text: "Street Brawl Hotfix:\n- Seraphim Wings: No longer grants damage reduction while in the air\n- Celestial Blessing: Cooldown increased from 30s to 40s" };
  const good = "seraphim wings got nerfed hard, no more damage reduction in the air so flying is way riskier now";
  assert.equal(keepToNotes(good, dl, "what changed"), good);
  assert.deepEqual(offNotes("celestials take longer after their ultimate", dl.text), ["ultimate", "celestials"]);
  assert.equal(keepToNotes("seraphim wings got nerfed. also celestials are slower after their ultimate.", dl, "what changed"), "seraphim wings got nerfed.");
  assert.equal(keepToNotes("wings got nerfed, so no more floating at y=-60", dl, "what changed"), "wings got nerfed");
  assert.equal(keepToNotes("their ult is dead now", dl, "what changed"), "");
  assert.match(plainChange(dl, "what changed"), /^seraphim wings: no longer/);
  let tries = 0;
  assert.match(await telegramAnswer(turn("what changed in the new deadlock patch", { notes: dl }), "", async () => { tries++; return "their ult is dead now"; }), /^seraphim wings/);
  assert.equal(tries, 2);
});

test("an old line only counts as repeated when it's the very same one", () => {
  assert.equal(soundsRepeated("Not even a little scared!", [], ["not even a little scared"]), true);
  assert.equal(soundsRepeated("not even a little bit worried", [], ["not even a little scared"]), false);
  assert.equal(soundsRepeated("nah", [], ["nah"]), false);
});
