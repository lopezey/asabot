import { test } from "node:test";
import assert from "node:assert/strict";
import { currentConversation, toTurns, fitTurns, estimateTokens, type ChatLine } from "../src/conversation.ts";

const MIN = 60_000, HOUR = 60 * MIN, now = 1_000 * HOUR;
let n = 0;
const line = (speaker: string, text: string, ago: number, more: Partial<ChatLine> = {}): ChatLine =>
  ({ id: String(++n), authorId: speaker, ts: now - ago, speaker, text, own: speaker === "Asa", ...more });

test("the conversation is everyone's lines in order, hers included", () => {
  const turns = toTurns(currentConversation([
    line("Asa", "chair's doing all the work", 2 * MIN), line("juno", "dizzy bought a chair", 5 * MIN),
    line("kev", "should he return it", MIN), line("dizzy", "  ", 3 * MIN)
  ], now));
  assert.deepEqual(turns.map(t => t.role), ["user", "assistant", "user"]);
  assert.deepEqual(JSON.parse(turns[0]!.content), { speaker: "juno", said: "dizzy bought a chair" });
  assert.equal(turns[1]!.content, "chair's doing all the work");
});

test("it survives an hour of quiet but not yesterday's conversation", () => {
  const texts = (l: ChatLine[]) => l.map(x => x.text);
  assert.deepEqual(texts(currentConversation([line("a", "old topic", 9 * HOUR), line("a", "new one", 2 * HOUR), line("b", "yep", HOUR)], now)), ["new one", "yep"]);
  assert.deepEqual(texts(currentConversation([line("a", "this morning", 5 * HOUR)], now)), [], "a long silence ends it");
  assert.equal(currentConversation(Array.from({ length: 60 }, (_, i) => line("a", "m" + i, i * 1000)), now).length, 24);
});

test("her bursts are one reply, pictures are described, replies to older lines say what they answer", () => {
  const turns = toTurns([
    line("kev", "draw a frog", 9 * MIN), line("Asa", "", 8 * MIN, { picture: "a frog in a hoodie" }), line("Asa", "there", 8 * MIN),
    line("juno", "look", 7 * MIN, { picture: "a burnt pizza" }), line("ramon", "lol", 6 * MIN),
    line("kev", "make it blue", 5 * MIN, { replyTo: { speaker: "Asa", said: "there" } })
  ]);
  assert.equal(turns[1]!.content, "[sent a picture: a frog in a hoodie]\nthere");
  assert.equal(JSON.parse(turns[2]!.content).picture_they_shared, "a burnt pizza");
  assert.deepEqual(JSON.parse(turns[4]!.content).replyingTo, { speaker: "Asa", said: "there" });
  const direct = toTurns([line("Asa", "no", 2 * MIN), line("kev", "why", MIN, { replyTo: { speaker: "Asa", said: "no" } })]);
  assert.equal(JSON.parse(direct[1]!.content).replyingTo, undefined, "obvious when it's the line before");
});

test("when it doesn't all fit, the oldest lines go and the newest stay", () => {
  const turns = toTurns(Array.from({ length: 24 }, (_, i) => line("a", `message number ${i} ` + "x".repeat(200), (24 - i) * MIN)));
  const system = "rules ".repeat(900), budget = 2600;
  const fitted = fitTurns(turns, system, "live", budget);
  assert.ok(fitted.length >= 4 && fitted.length < 24);
  assert.equal(fitted.at(-1), turns.at(-1));
  assert.ok(estimateTokens(system) + fitted.reduce((sum, t) => sum + estimateTokens(t.content) + 6, 0) <= budget);
  assert.equal(fitTurns(turns, "", "live", 1e6).length, 24);
  assert.equal(fitTurns(turns, "x".repeat(1e5), "live", budget).length, 4, "always some of it");
});

test("agreement, questions about the chat and empty comebacks are recognized", async () => {
  const { agreesWithHer, asksAboutChat, emptyComeback, turnNote, casualAngle } = await import("../src/policy.ts");
  for (const t of ["nah thats real", "facts", "ur right asa", "thats true tho", "so true", "yeah fair enough"]) assert.ok(agreesWithHer(t), t);
  for (const t of ["thats the worst take ive ever seen", "nah ur wrong", "is that real", "that was lag asa", "real madrid lost"]) assert.ok(!agreesWithHer(t), t);
  for (const t of ["asa who said they cant play tonight", "asa what day was my exam again", "what did dizzy say", "asa what time did ramon say he was getting on", "when did i say that"]) assert.ok(asksAboutChat(t), t);
  for (const t of ["who's ur least favorite", "what should i eat", "i died again", "say that again", "what did valve do to the map", "why did you pick that"]) assert.ok(!asksAboutChat(t), t);
  for (const t of ["so was your whole game then", "so was your aim", "that’s what she said"]) assert.ok(emptyComeback(t), t);
  for (const t of ["so are you eating it or nah?", "so you faceplanted instead", "lag don't make you miss every shot"]) assert.ok(!emptyComeback(t), t);
  const { silentPerson } = await import("../src/policy.ts");
  assert.equal(silentPerson("what time did ramon say he was getting on", ["juno", "dizzy"]), "ramon");
  assert.equal(silentPerson("what did ramon say", ["Ramón", "dizzy"]), null);
  for (const t of ["who said they cant play", "what did they say", "what did i just say"]) assert.equal(silentPerson(t, ["juno"]), null, t);
  const { disagreesWithHer } = await import("../src/policy.ts");
  for (const t of ["nah thats cap", "ur capping", "worst take ive seen", "thats not true", "nah", "youre wrong asa"]) assert.ok(disagreesWithHer(t), t);
  for (const t of ["nah thats real", "no cap", "bust a cap in him", "cap on the bottle", "same", "so true"]) assert.ok(!disagreesWithHer(t), t);
  assert.match(turnNote({ speaker: "kev", said: "nah thats cap", afterHers: true }, "Asa"), /Back up what you said.*[\s\S]*cap = a lie/);
  assert.doesNotMatch(turnNote({ speaker: "kev", said: "no cap that was good" }, "Asa"), /= a lie/);
  const agree = turnNote({ speaker: "Ramón", said: "nah thats real", afterHers: true }, "Asa");
  assert.match(agree, /agreeing with you. Stay on the side/);
  assert.equal(turnNote({ speaker: "Ramón", said: "nah thats real" }, "Asa"), "", "only when it's about what she said");
  assert.match(turnNote({ speaker: "kev", said: "who said they cant play", chat: [line("dizzy", "cant i have work", MIN), line("Asa", "ok", 0)] }, "Asa"), /- dizzy said: cant i have work\n- you said: ok/);
  assert.doesNotMatch(casualAngle("nah thats real", 0.2, true), /push back/);
});
