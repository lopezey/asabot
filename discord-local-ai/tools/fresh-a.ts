/** Everyday messages she was never tuned on. No pass marks: read what she says. Run with reply-test --file. */
import type { Scenario } from "./reply-scenarios.ts";
const R = "Ramón", K = "kev 2026", D = "Dizzy", J = "Juno";
const s = (name: string, steps: Scenario["steps"], more: Partial<Scenario> = {}): Scenario => ({ name, group: "question", maxWords: 80, steps, ...more });
export const scenarios: Scenario[] = [
  // Getting what someone means
  s("sarcasm", [{ from: K, to: "asa wow great advice i only lost 40 dollars" }]),
  s("pun", [{ from: D, to: "asa i used to be a banker but i lost interest" }]),
  s("walks into bar", [{ from: R, to: "asa a skeleton walks into a bar and orders a beer and a mop" }]),
  s("backhanded", [{ from: J, to: "asa ur actually kinda smart for a toaster" }]),
  s("bragging", [{ from: K, to: "asa just hit diamond after 3 years 😎" }]),
  s("humblebrag loss", [{ from: D, to: "asa we lost but i dropped 40 so its not my fault" }]),
  s("who is he", [{ from: R, say: "my cousin just totaled his car again" }, { from: J, say: "the third one??" }, { from: R, to: "asa should he even be allowed to drive" }]),
  s("take a side", [{ from: K, say: "cereal is a soup" }, { from: D, say: "no its not ur insane soup is hot" }, { from: K, to: "asa back me up" }]),
  s("gazpacho", [{ from: K, say: "cereal is a soup" }, { from: D, say: "no its not soup is hot" }, { from: K, to: "asa is gazpacho hot" }]),
  s("whats he mean", [{ from: D, say: "bro really said the quiet part out loud" }, { from: J, to: "asa what does dizzy mean by that" }]),
  s("shorthand plan", [{ from: J, to: "asa if i leave at 6:40 and its a 25 min drive am i late for 7" }]),
  s("hypothetical", [{ from: R, to: "asa would u rather fight 1 horse sized duck or 100 duck sized horses" }]),
  s("trolley", [{ from: D, to: "asa trolley problem but the one guy is kev" }]),
  s("trick question", [{ from: K, to: "asa whats heavier a pound of feathers or a pound of bricks" }]),
  s("sister trick", [{ from: K, to: "asa sally has 3 brothers and each brother has 2 sisters how many sisters does sally have" }]),
  s("letters", [{ from: R, to: "asa how many rs in strawberry" }]),
  s("math", [{ from: J, to: "asa split 87.50 between 4 of us with 20% tip" }]),
  // Knowing things
  s("game tip", [{ from: D, to: "asa how do i stop dying to malenia" }]),
  s("compare games", [{ from: K, to: "asa is hollow knight harder than cuphead" }]),
  s("movie ending", [{ from: J, to: "asa explain the ending of inception" }]),
  s("history", [{ from: R, to: "asa why did rome fall" }]),
  s("pc help", [{ from: K, to: "asa my pc keeps shutting off when i play games but its fine on youtube" }]),
  s("cooking fix", [{ from: J, to: "asa i put way too much salt in my soup" }]),
  s("song lyric joke", [{ from: D, to: "asa never gonna give you up" }]),
  s("meme quote", [{ from: K, to: "asa its over 9000" }]),
  s("anakin", [{ from: R, to: "asa i have the high ground" }]),
  // Following along
  s("correction", [{ from: J, to: "asa who won the 2022 world cup", asa: "france" }, { from: J, to: "it was argentina", reply: true }]),
  s("why that", [{ from: D, to: "asa pizza or burgers", asa: "burgers" }, { from: D, to: "why", reply: true }]),
  s("then what", [{ from: K, to: "asa should i text my ex", asa: "no" }, { from: K, to: "too late", reply: true }]),
  s("changed plan", [{ from: J, say: "movie at 8 or 10?" }, { from: D, say: "i work til 9" }, { from: J, to: "asa which one then" }]),
  s("compliment back", [{ from: J, to: "asa that was actually funny ngl" }]),
  s("vague", [{ from: D, to: "asa thoughts" }], { mayStayQuiet: true })
];
