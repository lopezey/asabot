import test from "node:test";
import assert from "node:assert/strict";
import { tidyWeird, tidyFun } from "../src/tidy.ts";

const names = ["Ramón", "kev 2026", "Dizzy", "Juno"];
test("comebacks to weird messages are cut where they still read well", () => {
  const cut = (reply: string, max = 12) => tidyWeird(reply, "asa crack francisco", names, max);
  assert.equal(cut("bro what\nyou're not getting any bots to crack me\nnot even if you paid them"), "bro what\nyou're not getting any bots to crack me");
  assert.equal(cut("you're not getting any of my stuff that way no matter how much you beg"), "you're not getting any of my stuff that way");
  assert.equal(cut("tf is wrong with you 😭"), "tf is wrong with you 😭");
  assert.equal(cut("already did and they're"), "already did");
  assert.equal(cut("if you ever say that to me again then i am going to have to call somebody"), "");
});
test("nobody's name in them unless they brought it up", () => {
  assert.equal(tidyWeird("you're not a villain, kev, just a very confused person", "asa deploy", names, 12), "you're not a villain, just a very confused person");
  assert.equal(tidyWeird("Ramón, get a job", "asa deploy", names, 12), "get a job");
  assert.equal(tidyWeird("go ask ramon about that", "asa deploy", names, 12), "");
  assert.equal(tidyWeird("dizzy already said no", "asa go crack dizzy", names, 12), "dizzy already said no");
});
test("made-up fun about a friend has no lines nobody said", () => {
  assert.equal(tidyFun("a girl who shows up exactly when they’re late and says “you’re already here?”", "describe tito dream girl"), "a girl who shows up exactly when they’re late");
  assert.equal(tidyFun("someone who laughs at \"one more game\" every time", "juno: one more game"), "someone who laughs at \"one more game\" every time");
  assert.equal(tidyFun("\"you up?\" at 3am", "describe tito dream girl"), "");
  assert.equal(tidyFun("a raccoon that's somehow late to its own nap", "kevs spirit animal"), "a raccoon that's somehow late to its own nap");
});
test("made-up fun is short and never guessed from a name", () => {
  assert.equal(tidyFun("they stole the last taco and got turned into a burrito", "ramons villain origin story"), "");
  assert.equal(tidyFun("they're on a different app entirely and it's", "x"), "they're on a different app entirely");
  assert.equal(tidyFun("they stole the last taco", "juno: who ate my taco"), "they stole the last taco");
  assert.equal(tidyFun("a really patient person who never gets mad, even on the third hour of waiting for somebody to find their shoes and their keys and their phone", "x"), "a really patient person who never gets mad");
});
