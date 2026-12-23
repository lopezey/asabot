import test from "node:test";
import assert from "node:assert/strict";
import { afterThinking, answerPrompt, jokePrompt, jokeSetup, realQuestion, saidIn, transcript, worthKnowing } from "../src/smart.ts";
import { famousLine } from "../src/lines.ts";
import { cueNote } from "../src/cues.ts";

test("real questions and problems get the answering prompt, banter and questions about her don't", () => {
  for (const t of ["asa split 87.50 between 4 of us with 20% tip", "asa how do i stop dying to malenia", "asa my pc keeps shutting off when i play games", "asa i put way too much salt in my soup", "asa which one then", "asa if u pass the person in 2nd place what place are u in", "asa if the raid starts at 9 and takes 2 and a half hours when are we done", "asa what does dizzy mean by that"])
    assert.equal(realQuestion(t, "Asa"), true, t);
  for (const t of ["asa how are u today", "asa ur so annoying", "asa im starving", "asa wyd", "asa do u love me", "who is the tightest pony?", "asa whos the most cooked", "when we start the butlerian jihad, we will put you towards the end of the list", "the movies cut out like 80% of the interesting stuff"])
    assert.equal(realQuestion(t, "Asa"), false, t);
});

test("a joke with a setup is recognized", () => {
  for (const t of ["asa i used to be a banker but i lost interest", "asa a skeleton walks into a bar and orders a beer and a mop"]) assert.equal(jokeSetup(t, "Asa"), true, t);
  for (const t of ["asa i work til 9", "asa im so tired bro"]) assert.equal(jokeSetup(t, "Asa"), false, t);
});

test("her working out is never sent", () => {
  assert.equal(afterThinking("# 87.50 + 20% = 105, over 4\nSAY: 26.25 each"), "26.25 each");
  assert.equal(afterThinking("# ran out of room before"), "");
  assert.equal(afterThinking("26.25 each"), "26.25 each");
  assert.equal(afterThinking('# x\nSAY: "10"'), "10");
});

test("the chat reads in order, with their message last and only once", () => {
  const chat = [{ speaker: "Juno", text: "8 or 10?", own: false }, { speaker: "Asa", text: "idk", own: true }, { speaker: "Dizzy", text: "i work til 9", own: false }];
  assert.equal(transcript(chat, "Juno", "which one then", "Asa"), "Juno: 8 or 10?\nAsa: idk\nDizzy: i work til 9\nJuno: which one then");
  assert.equal(transcript(chat, "Dizzy", "i work til 9", "Asa").split("i work til 9").length, 2);
});

test("what changes between messages comes last in the prompt", () => {
  assert.ok(answerPrompt("Asa", "\nEXTRA").endsWith("\nEXTRA"));
  assert.match(jokePrompt("Asa"), /SAY:/);
});

test("famous lines and misread moments are pointed out, ordinary ones aren't", () => {
  assert.match(famousLine("asa i have the high ground"), /Obi-Wan/);
  assert.equal(famousLine("asa i work til 9"), "");
  const cue: [string, string][] = [["asa wow great advice i only lost 40 dollars", ""], ["it was argentina", "france"], ["no its canberra", "sydney"], ["too late", "no"], ["ur actually kinda smart for a toaster", ""], ["asa just hit diamond after 3 years", ""], ["asa we lost but i dropped 40 so its not my fault", ""]];
  for (const [said, hers] of cue) assert.notEqual(cueNote(said, hers, 0), "", said);
  const none: [string, string][] = [["thats cap", "claymore"], ["you were funny before", ""], ["i got gold for my birthday", ""], ["it was good", "eh"], ["its raining", "ok"], ["that is not right", "x"], ["it was argentina", ""], ["ur not funny", ""]];
  for (const [said, hers] of none) assert.equal(cueNote(said, hers, 0), "", said);
  const ways = new Set([0, 0.3, 0.6, 0.9].map(r => cueNote("asa i got hired", "", r)));
  assert.ok(ways.size >= 3);
});

test("kept chat lines read as what was said", () => {
  assert.equal(saidIn('{"speaker":"Juno","said":"8 or 10?"}'), "8 or 10?");
  assert.equal(saidIn("plain text"), "plain text");
});

test("she knows the date, and Taiwan's facts only when it comes up", () => {
  const now = new Date("2026-12-23T12:00:00Z");
  assert.match(worthKnowing("Juno: is the ps5 pro worth it", now), /2026-12-23/);
  assert.doesNotMatch(worthKnowing("Juno: is the ps5 pro worth it", now), /Taiwan/);
  assert.match(worthKnowing("Ramón: is taiwan a country", now), /run itself/);
});
