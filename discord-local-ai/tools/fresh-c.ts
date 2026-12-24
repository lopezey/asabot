/** A third set, for puns, game tips and who's free when. Written after those fixes and kept to check them. Run with reply-test --file. */
import type { Scenario } from "./reply-scenarios.ts";
const R = "Ramón", K = "kev 2026", D = "Dizzy", J = "Juno";
const s = (name: string, steps: Scenario["steps"], more: Partial<Scenario> = {}): Scenario => ({ name, group: "question", maxWords: 80, steps, ...more });
export const scenarios: Scenario[] = [
  // Puns and jokes
  s("juice", [{ from: D, to: "asa i got fired from the orange juice factory i couldnt concentrate" }]),
  s("piano", [{ from: R, to: "asa i used to be addicted to the hokey pokey but i turned myself around" }]),
  s("scarecrow", [{ from: K, to: "asa why did the scarecrow win an award" }]),
  s("bear", [{ from: J, to: "asa what do you call a bear with no teeth" }]),
  s("clock", [{ from: D, to: "asa im reading a book about clocks its about time" }]),
  // Shaped like one, but real
  s("real move", [{ from: J, to: "asa i used to live in texas but i moved for work" }]),
  s("real fired", [{ from: R, to: "asa i got fired from my job at the warehouse today" }], { group: "serious" }),
  s("real cat", [{ from: K, to: "asa my cat keeps knocking my drinks off the desk what do i do" }]),
  // Games
  s("netherite", [{ from: J, to: "asa where do i find ancient debris" }]),
  s("nameless king", [{ from: D, to: "asa how do i beat the nameless king in ds3" }]),
  s("voodoo", [{ from: K, to: "asa how do i summon the wall of flesh in terraria" }]),
  s("mantis", [{ from: R, to: "asa how do i beat mantis lords" }]),
  s("umbreon", [{ from: J, to: "asa how do i evolve eevee into umbreon" }]),
  s("deadlock", [{ from: K, to: "asa whats the best build for vindicta in deadlock" }]),
  // Not a game, though it sounds like one
  s("beat traffic", [{ from: D, to: "asa how do i beat traffic on the way to work" }]),
  s("guitar", [{ from: J, to: "asa whats the best way to learn guitar" }]),
  // Who's free when
  s("raid time", [{ from: D, say: "raid at 7 or 9" }, { from: K, say: "i gotta leave by 8" }, { from: D, to: "asa which one" }]),
  s("dinner time", [{ from: J, say: "dinner at 6 or 8?" }, { from: R, say: "i get off at 7" }, { from: J, to: "asa when should we go" }]),
  s("three times", [{ from: K, say: "lobby at 5, 7 or 9" }, { from: J, say: "busy til 6:30" }, { from: R, say: "i have to go at 8" }, { from: K, to: "asa pick one that works" }]),
  s("nobody can", [{ from: D, say: "6 or 7?" }, { from: R, say: "im at work until 8" }, { from: D, to: "asa so which one" }])
];
