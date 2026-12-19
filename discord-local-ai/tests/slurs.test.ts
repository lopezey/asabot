import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { hasSlur, insteadOfSlur, withoutSlurs } from "../src/slurs.ts";
import { Corpus } from "../src/corpus.ts";
import { MemoryStore } from "../src/memory.ts";
import { generateComfyImage, ImageRefusedError } from "../src/comfy.ts";
import { guessable } from "../src/whosaid.ts";

// Built from pieces so the words themselves aren't spelled out in the repo.
const N = "n" + "igg", F = "f" + "agg", R = "ret" + "ard";
const BAD = [N + "er", N + "a", N.toUpperCase() + "AS", "n1" + "gg" + "a", F + "ot", R + "ed", "n i g g a", "**" + N + "a**", "n\u0301" + N.slice(1) + "er", "bro " + N + "a what", "n" + "ga pls"];

test("slurs are caught in their usual disguises, ordinary words aren't", () => {
  for (const t of BAD) assert.ok(hasSlur(t), t.length + " letters");
  for (const t of ["niger is a country", "spicy food", "maine coon cat", "snigger at that", "raccoon", "a chunky sweater", "night night", "retro games", "faguette", "bigger", "nagging", "cocoon", "japan", "dynamite", "no u", "shit fuck damn"]) assert.ok(!hasSlur(t), t);
  for (const r of [0, 0.5, 0.999]) assert.ok(!hasSlur(insteadOfSlur(r)));
});

test("she's never shown one, remembers one, quotes one or draws one", async () => {
  const dir = mkdtempSync(join(tmpdir(), "asa-slur-"));
  const c = new Corpus(join(dir, "corpus.json"));
  for (let i = 0; i < 12; i++) c.add({ id: String(i), channelId: "c", authorId: "a" + i, ts: Date.now() - 86_400_000, text: i % 2 ? `${N}a that claymore swing number ${i} is so slow` : `that claymore swing number ${i} is so slow` }, "Asa", false);
  const lines = c.examplesFor("claymore swing").lines;
  assert.ok(lines.length >= 3 && lines.every(l => !hasSlur(l)));
  const s = new MemoryStore(join(dir, "store.json"));
  assert.ok(lines.some(l => l.startsWith("bro that claymore swing")), "the line still teaches her, without the word");
  assert.equal(withoutSlurs(`${N}as really thought`), "yall really thought");
  assert.equal(withoutSlurs(`that was ${R}ed lol`), "that was stupid lol");
  assert.equal(withoutSlurs("tr" + "anny"), null);
  assert.ok(s.observeUtterance(`what is this ${N}a doing over here`, "text"));
  assert.ok(!hasSlur(s.stylePromptSection("text")));
  assert.equal(s.addFact("x", `x calls everyone ${N}a`), null);
  assert.ok(!guessable(`this ${N}a really said that to my face today`));
  await assert.rejects(generateComfyImage({ prompt: "a frog", memeTop: N + "a", memeBottom: "" }), ImageRefusedError);
});
