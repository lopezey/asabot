import test from "node:test";
import assert from "node:assert/strict";
import { likeTheGroup } from "../src/texting.ts";
import { asTheySaidIt, comesFrom, fromPage } from "../src/gametips.ts";
import { justPicking, pickNote, transcript, whoIsWho } from "../src/smart.ts";

test("long answers are typed like the group types", () => {
  assert.equal(likeTheGroup("It scatters blue light — because of the air. However, it's not actually blue."), "it scatters blue light, cause of the air. but it's not actually blue");
  assert.equal(likeTheGroup("buy it, although it's going to cost you"), "buy it, even tho it's gonna cost you");
  assert.equal(likeTheGroup("Rome fell in 476. The east kept going until 1453."), "Rome fell in 476. the east kept going until 1453");
  assert.equal(likeTheGroup("he ruled 1624–1662"), "he ruled 1624-1662");
  assert.equal(likeTheGroup("a number that shows how likely you are to pay"), "a number that shows how likely you are to pay");
  assert.equal(likeTheGroup("the movie is \"Because I Said So\""), "the movie is \"Because I Said So\"");
  assert.equal(likeTheGroup("wait..."), "wait...");
});
test("what they'll send or use somewhere else stays as written", () => {
  const mail = "I am unable to attend — because of illness.";
  assert.equal(likeTheGroup(mail, "write me an email to my boss"), mail);
  assert.equal(likeTheGroup("- one — two\n- three", "list them"), "- one — two\n- three");
});
test("a game tip keeps only what the wiki page says", () => {
  const page = "- Ancient Debris is rarely found at low altitudes in the Nether.\n- Netherite Scrap is obtained by smelting ancient debris.";
  assert.equal(fromPage("dig at y-level 12 in the nether, look for ancient debris, smelt it into netherite scrap", page, ""), "look for ancient debris, smelt it into netherite scrap");
  const umbreon = "Umbreon evolves from Eevee when leveled up with high friendship (220 before Generation VIII or 160 since) during the night";
  assert.equal(fromPage("level up your eevee at night with high friendship (160+ since gen 8).", umbreon, ""), "level up your eevee at night with high friendship (160+ since gen 8).");
  assert.equal(fromPage("after it transforms, use a molten pickaxe forged by dwarves.", "The Eye transforms at half health.", ""), "");
});
test("someone else's story stays theirs", () => {
  const l = (speaker: string, text: string, own = false) => ({ speaker, text, own });
  const note = whoIsWho([l("kev", "my sister crashed the car")], "Juno", "what should he say to her");
  assert.match(note, /"she" and "her" mean kev's sister/);
  assert.match(note, /"he" and "him" mean kev\b(?!')/);
  assert.match(whoIsWho([l("kev", "my brother got fired")], "Juno", "what should i tell him"), /mean kev's brother/);
  assert.equal(whoIsWho([l("Juno", "my sister crashed the car")], "Juno", "what should i say to her"), "", "her own story");
  assert.equal(whoIsWho([l("kev", "gm")], "Juno", "who is he"), "");
  assert.equal(whoIsWho([l("kev", "my pc broke")], "Juno", "how do vaccines work"), "");
});
test("finding something means reading about where it comes from", () => {
  assert.equal(comesFrom("- Netherite Scrap - an item obtained by smelting ancient debris, used to craft ingots.", "Netherite"), "ancient debris");
  assert.equal(comesFrom("- A slimeball is commonly dropped by slimes.", "Slimeball"), "slimes");
  assert.equal(comesFrom("- Diamond ore generates below Y=16.", "Diamond Ore"), null);
});
test("the page is the thing they named", () => {
  assert.equal(asTheySaidIt("Netherite Ingot", "how do i find netherite in minecraft"), "Netherite");
  assert.equal(asTheySaidIt("Wall of Flesh", "how do i beat the wall of flesh"), "Wall of Flesh");
  assert.equal(asTheySaidIt("Diamond Ore", "where do i find diamond"), "Diamond Ore");
  assert.equal(asTheySaidIt("Life Crystal", "how do i get more hearts"), "Life Crystal");
});
test("what's left of a tip stands on its own", () => {
  assert.equal(fromPage("be there at 9:15 pm, with a summoning item, and kill the servants.", "The Eye spawns servants. Its summoning item is easy to craft. Kill the servants.", ""), "kill the servants.");
});
test("a name that's also a word isn't part of the question", () => {
  assert.doesNotMatch(transcript([], "Dizzy", "what should i eat", "Asa"), /dizzy/i);
  assert.match(transcript([{ speaker: "Juno", text: "gm", own: false }], "Dizzy", "what should i eat", "Asa"), /Dizzy: what should i eat$/);
  assert.ok(justPicking("asa what should i eat") && justPicking("what game should i play with my little brother") && !justPicking("what should i do if my pc wont boot"));
  assert.notEqual(pickNote("what should i eat", 0), pickNote("what should i eat", 0.9));
  assert.equal(pickNote("what should i play"), "");
  for (const t of ["im vegetarian what should i eat", "what should i cook with eggs and rice", "what should i eat i dont eat pork"]) assert.equal(pickNote(t), "", t);
});
