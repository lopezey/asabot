/** A fourth set, for pun comebacks, Deadlock and real stories shaped like puns. Written after those fixes and kept to check them. Run with reply-test --file. */
import type { Scenario } from "./reply-scenarios.ts";
const R = "Ramón", K = "kev 2026", D = "Dizzy", J = "Juno";
const s = (name: string, steps: Scenario["steps"], more: Partial<Scenario> = {}): Scenario => ({ name, group: "question", maxWords: 80, steps, ...more });
export const scenarios: Scenario[] = [
  // Puns, told jokes and riddles
  s("tailor", [{ from: D, to: "asa i used to be a tailor but i wasnt suited for it" }]),
  s("soda", [{ from: J, to: "asa i got fired from the soda factory it was soda pressing" }]),
  s("glue", [{ from: K, to: "asa im reading a book about glue i cant put it down" }]),
  s("told joke", [{ from: R, to: "asa why did the math book look sad because it had too many problems" }]),
  s("noodle", [{ from: J, to: "asa what do you call a fake noodle" }]),
  s("eggs", [{ from: K, to: "asa why dont eggs tell jokes" }]),
  // Shaped like one, but real
  s("real league", [{ from: D, to: "asa i used to be good at league now im trash" }]),
  s("real book", [{ from: J, to: "asa im reading a book about the roman empire and its really good" }]),
  s("real diet", [{ from: R, to: "asa im on a low carb diet and i miss bread so much" }]),
  s("real doctor", [{ from: K, to: "asa my doctor said my blood pressure is too high" }], { group: "serious" }),
  s("real fired two", [{ from: D, to: "asa i was fired from the restaurant and idk how to tell my mom" }], { group: "serious" }),
  // Deadlock
  s("counter seven", [{ from: K, to: "asa how do i counter seven in deadlock" }]),
  s("abrams build", [{ from: R, to: "asa what should i build on abrams in deadlock" }]),
  s("metal skin", [{ from: J, to: "asa what does metal skin do in deadlock" }]),
  s("deadlock map", [{ from: D, to: "asa where are the sinners sacrifices on the deadlock map" }]),
  // Other games still work
  s("terraria", [{ from: K, to: "asa how do i beat the eye of cthulhu in terraria" }]),
  s("no such game", [{ from: J, to: "asa how do i beat the third boss in blorbo quest 9" }]),
  // Plain questions still work
  s("tip", [{ from: R, to: "asa whats 18% tip on 64" }]),
  s("meet", [{ from: D, say: "gym at 4 or 6?" }, { from: J, say: "im in class til 5" }, { from: D, to: "asa which one" }])
];
