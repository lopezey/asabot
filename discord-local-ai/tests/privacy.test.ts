import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MemoryStore } from "../src/memory.ts";
import { groundedNotes, parseProfileAnswer, parseTopics, sanitizeNotes, sensitiveNote, signatureSayings, tellingMessages, wordsTheyReturnTo } from "../src/profiles.ts";

const file = () => join(mkdtempSync(join(tmpdir(), "asa-priv-")), "store.json");
const DAY = 86_400_000;

test("what someone says in a DM stays between them", () => {
  const s = new MemoryStore(file());
  s.checkExplicitRemember("Dizzy", "remember that i play the banjo", { userId: "1", dm: true });
  s.addFact("Juno", "Juno mains Seven in Deadlock", { userId: "2" });
  const server = { userId: "1", speaker: "Dizzy", said: "what does dizzy do, banjo?", people: ["Dizzy", "Juno"] };
  assert.doesNotMatch(s.memoryPromptSection("Asa", server), /banjo/, "not in the server, even for them");
  assert.match(s.memoryPromptSection("Asa", { ...server, dm: true }), /banjo .*told you in private/);
  assert.doesNotMatch(s.memoryPromptSection("Asa", { userId: "2", speaker: "Juno", dm: true, said: "does dizzy play banjo", people: ["Dizzy"] }), /banjo/, "not in someone else's DM");
  // /memory
  assert.equal(s.listFacts({ userId: "2", speaker: "Juno", dm: true }).length, 1);
  assert.equal(s.removeFact("banjo", { userId: "2", speaker: "Juno", dm: true }), null);
  assert.equal(s.clearFacts({ userId: "2", speaker: "Juno", dm: true }), 1);
  assert.equal(s.listFacts().length, 1, "someone else's private memory survives their clear");
});

test("saying it in the server too makes it no secret", () => {
  const s = new MemoryStore(file());
  s.addFact("Dizzy", "Dizzy plays the banjo", { userId: "1", dm: true });
  assert.equal(s.addFact("Dizzy", "Dizzy plays the banjo", { userId: "1" }), null);
  assert.match(s.memoryPromptSection("Asa", { said: "banjo", people: [] }), /banjo/);
  s.addFact("Juno", "Juno hates olives", { userId: "2", dm: true });
  assert.ok(s.addFact("Dizzy", "Juno hates olives", { userId: "1" }), "no 'already saved' hint about someone else's secret");
});

test("old memories count as private until proven otherwise, and old DM samples are dropped", () => {
  const f = file();
  writeFileSync(f, JSON.stringify({ nextFactId: 3, facts: [{ id: 1, speaker: "Juno", text: "Juno is moving in May", addedAt: 1 }, { id: 2, speaker: "Ramón", text: "Ramón mains Haze", addedAt: 1 }], styleEnabled: true,
    style: { textCount: 3, textSamples: ["something said in a dm once"], voiceSamples: [], vocab: {} } }));
  const s = new MemoryStore(f);
  assert.equal(s.memoryPromptSection("Asa", { said: "is juno moving in may, does ramon main haze", people: ["Juno", "Ramón"] }), "");
  assert.equal(s.factsWithoutOrigin().length, 2);
  s.setOrigin(2, "server");
  s.setOrigin(1, "dm");
  assert.match(s.memoryPromptSection("Asa", { said: "haze", people: ["Ramón"] }), /Haze/);
  assert.match(s.memoryPromptSection("Asa", { speaker: "Juno", dm: true, said: "moving", people: ["Juno"] }), /moving in May/);
  assert.doesNotMatch(readFileSync(f, "utf8"), /said in a dm once/);
});

test("only facts that matter right now are brought up", () => {
  const s = new MemoryStore(file());
  for (let i = 0; i < 20; i++) s.addFact("Someone" + i, `Someone${i} collects item${i}xyz`, { userId: String(i) });
  assert.equal(s.memoryPromptSection("Asa", { said: "good morning", people: ["Nobody"] }), "");
  assert.match(s.memoryPromptSection("Asa", { said: "good morning", people: ["Someone7"] }), /item7xyz/);
});

test("profile notes need something specific they keep coming back to", () => {
  const now = 400 * DAY;
  const msgs = [
    ...["i main dynamo now", "my dynamo is cracked", "dynamo ult is so good", "why does nobody pick dynamo"].map((text, i) => ({ text, ts: now - (40 + i * 3) * DAY })),
    { text: "lemme make my big sandwich rq", ts: now - 30 * DAY }, { text: "new samsung monitor gets here friday", ts: now - 2 * DAY }, { text: "my dynamo got my molar pulled", ts: now - DAY }
  ];
  const others = Array.from({ length: 50 }, (_, i) => ({ text: `random words about nothing ${i}` }));
  const words = wordsTheyReturnTo(msgs, others);
  assert.ok(words.includes("dynamo") && !words.includes("sandwich"));
  const topics = parseTopics('{"topics":["Dynamo","made up thing"]}', words);
  assert.deepEqual(topics, ["dynamo"]);
  const note = (text: string, kind: string, proof: string) => ({ text, kind, proof });
  const kept = groundedNotes([
    note("mains dynamo in deadlock", "role", "i main dynamo now"),
    note("enjoys playful banter and memes", "style", "my dynamo is cracked"),
    note("makes big sandwiches", "ongoing", "lemme make my big sandwich"),
    note("getting a samsung monitor friday", "ongoing", "new samsung monitor gets here friday"),
    note("plays dynamo at tournaments", "role", "i won a dynamo tournament"),
    note("had a molar pulled", "ongoing", "got my molar pulled")
  ], msgs, topics, now) as { text: string }[];
  assert.deepEqual(kept.map(k => k.text), ["mains dynamo in deadlock", "getting a samsung monitor friday"]);
  assert.ok(tellingMessages(msgs, topics).some(m => m.text === "i main dynamo now"));
});

test("private topics are never noted, and cut-off answers keep the finished notes", () => {
  for (const t of ["got a molar pulled", "lives near omaha ne", "from texas", "supports palestine", "fights with their wife", "thinks trump won"]) assert.ok(sensitiveNote(t), t);
  for (const t of ["mains dynamo in deadlock", "replays knights of the old republic", "plays pokemon showdown", "wants a steam machine"]) assert.ok(!sensitiveNote(t), t);
  assert.equal(parseProfileAnswer('{"notes":[{"text":"mains haze","kind":"role"},{"text":"plays tf2","kind":"interest"},{"text":"cut o').length, 2);
  assert.equal(sanitizeNotes([{ text: "from texas", kind: "interest" }], 1).length, 0);
});

test("questions about a friend are answered from what's known, never searched or guessed", async () => {
  const { friendMentioned, asksAboutFriend, friendFacts, inventedReason } = await import("../src/policy.ts");
  const names = ["Juno", "kev 2026", "Ramón", "Dizzy"];
  assert.equal(friendMentioned("any news about juno", names), "Juno");
  assert.equal(friendMentioned("whats kevs main", names), "kev 2026");
  assert.equal(friendMentioned("what time does ramon get on", names), "Ramón");
  assert.equal(friendMentioned("when does gta 6 come out", names), null);
  assert.equal(asksAboutFriend("asa what does dizzy do for fun", names, "Ramón"), "Dizzy");
  assert.equal(asksAboutFriend("what do u know about me", names, "Ramón"), "Ramón");
  assert.equal(asksAboutFriend("dizzy is so bad at this", names, "Ramón"), null);
  const { noClue, cannedOrEcho } = await import("../src/policy.ts");
  for (const r of [0, 0.3, 0.6, 0.99]) assert.doesNotMatch(noClue("Ramón", [], r), /\{name\}|who\?|never heard of|ó/);
  assert.ok(cannedOrEcho("asa i'm crying this game is so bad 😭", "asa im crying this game is so bad 😭".replace("im", "i'm")) && cannedOrEcho("not much just vibin", "whats good"));
  assert.ok(!cannedOrEcho("no u", "fuck you") && !cannedOrEcho("this game is trash", "asa im crying this game is so bad"));
  const d = { name: "Dizzy", said: ["finally got my minecraft server running"], notes: [] };
  assert.match(friendFacts(d, "Ramón"), /everything you know about Dizzy: said "finally got my minecraft/);
  assert.match(friendFacts({ name: "Dizzy", said: [], notes: [] }, "Ramón"), /Dizzy is a friend from this server, but you haven't heard/);
  assert.ok(inventedReason("dizzy just plays fortnite and streams", [d], "what does dizzy do for fun"));
  assert.ok(!inventedReason("messing with their minecraft server", [d], "what does dizzy do for fun"));
  assert.ok(!inventedReason("no clue, dizzy never mentioned any hobbies", [d], "what does dizzy do for fun"));
});

test("catchphrases are theirs alone and used over several days", () => {
  const theirs = Array.from({ length: 12 }, (_, i) => ({ text: i % 2 ? "hell naw dude" : "what dat mean tho", ts: i * DAY }));
  const others = Array.from({ length: 60 }, () => ({ text: "good game everyone" }));
  assert.ok(signatureSayings(theirs, others).some(s => s.includes("hell naw")));
  assert.deepEqual(signatureSayings(theirs.map(m => ({ ...m, ts: 0 })), others), [], "one day of spam isn't a catchphrase");
});
