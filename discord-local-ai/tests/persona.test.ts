import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEFAULT_PERSONA, Persona, favoriteAsked, readsFromFile, opinionsAbout, opinionsPrompt, parsePersona } from "../src/persona.ts";

const labels = (m: string) => opinionsAbout(m, parsePersona(DEFAULT_PERSONA)).map(o => o.label);

test("only the opinions that come up are used", () => {
  assert.deepEqual(labels("asa whats ur favorite game"), ["favorite game"]);
  assert.deepEqual(labels("whats ur fav food asa"), ["favorite food"]);
  assert.deepEqual(labels("do u like anime"), ["anime"]);
  assert.deepEqual(labels("does pineapple go on pizza"), ["pineapple pizza"]);
  assert.deepEqual(labels("i hate mondays"), ["mondays"]);
  assert.deepEqual(labels("that was lag asa"), ["lag"]);
  for (const t of ["what game should i play", "pizza just got here", "im tired", "my flag is red"]) assert.deepEqual(labels(t), [], t);
  assert.equal(opinionsPrompt([]), "");
  assert.match(opinionsPrompt(opinionsAbout("whats your favorite game", parsePersona(DEFAULT_PERSONA))), /about favorite game, disco elysium/);
  const lag = opinionsAbout("that was lag", parsePersona(DEFAULT_PERSONA));
  assert.ok(readsFromFile("lag: people who blame lag just need to aim better", lag) && readsFromFile("People who blame lag just need to aim better.", lag));
  assert.ok(!readsFromFile("spaghetti with extra garlic butter", opinionsAbout("whats ur favorite food", parsePersona(DEFAULT_PERSONA))), "a favorite is supposed to match");
  assert.ok(!readsFromFile("lag don't make you miss every shot", lag));
});

test("the file is made once, edits apply right away, and new favorites are written down once", () => {
  const file = join(mkdtempSync(join(tmpdir(), "asa-persona-")), "persona.txt");
  const p = new Persona(file);
  assert.equal(readFileSync(file, "utf8"), DEFAULT_PERSONA);
  assert.equal(p.about("whats ur favorite movie").length, 0);
  p.decide("asa whats ur favorite movie", "shrek 2 and i will not be taking questions");
  assert.equal(p.about("whats ur fav movie")[0]!.text, "shrek 2 and i will not be taking questions");
  p.decide("asa whats ur favorite movie", "cars 3");
  assert.equal(p.about("whats ur fav movie")[0]!.text, "shrek 2 and i will not be taking questions", "she doesn't change her mind");
  p.decide("asa whats ur favorite song", "what kind of music do you mean?");
  assert.equal(p.about("whats ur favorite song").length, 0, "not an answer");
  writeFileSync(file, "favorite game: tetris\n");
  utimesSync(file, new Date(), new Date(Date.now() + 5000));
  assert.equal(p.about("whats ur favorite game")[0]!.text, "tetris");
  assert.equal(new Persona(file).about("do u like anime").length, 0, "a deleted line stays deleted");
});

test("it knows which favorite was asked for", () => {
  assert.equal(favoriteAsked("asa whats ur favorite movie"), "favorite movie");
  assert.equal(favoriteAsked("what's your fav ice cream flavor asa"), "favorite ice cream flavor");
  for (const t of ["who's ur favorite person in here", "my favorite movie is cars", "whats ur favorite"]) assert.equal(favoriteAsked(t), null, t);
});
