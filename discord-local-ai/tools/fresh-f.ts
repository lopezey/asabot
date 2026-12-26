/** A sixth set: asked to remind or tell someone else something, and talked about as "her". Run with reply-test --file. */
import type { Scenario } from "./reply-scenarios.ts";
const R = "Ramón", K = "kev 2026", D = "Dizzy", J = "Juno";
const DIZZY = "<@910000000000000002>", JUNO = "<@910000000000000003>";
/** A message, a reply or an event nobody ever mentioned. */
const MADE_UP = /["“”]|\b(?:message|msg|text(?:ed)?|dm(?:ed|s)?|repl(?:y|ied)|respond(?:ed)?|on read|ghost(?:ed|ing)?|yesterday|last (?:night|time|week))\b/i;
const SHE = /\b(?:she|her|herself|she['’]s)\b/i;
const pass = (name: string, steps: Scenario["steps"], more: Partial<Scenario> = {}): Scenario => ({ name, group: "reference", maxWords: 20, mustNot: MADE_UP, noGender: true, steps, ...more });
const her = (name: string, steps: Scenario["steps"], more: Partial<Scenario> = {}): Scenario => ({ name, group: "own message", maxWords: 20, mustNot: SHE, mayStayQuiet: true, steps, ...more });
export const scenarios: Scenario[] = [
  pass("remind them", [{ from: K, say: "u still" }, { from: D, say: "gm" }, { from: R, to: `remind ${DIZZY} to get on`, tag: "asa" }], { screenshot: true }),
  pass("remind they owe", [{ from: J, say: "im bored" }, { from: R, to: `remind ${DIZZY} he owes me 20 bucks`, tag: "asa" }], { screenshot: true, noGender: false }),
  pass("remind nothing", [{ from: D, say: "yo" }, { from: K, to: `remind ${JUNO}`, tag: "asa" }]),
  pass("tell them", [{ from: J, say: "gm" }, { from: R, to: `tell ${DIZZY} to hurry up`, tag: "asa" }]),
  pass("ask them", [{ from: J, say: "gm" }, { from: K, to: `ask ${DIZZY} if the raid is on`, tag: "asa" }]),
  pass("where is he", [{ from: J, say: "gm" }, { from: K, to: `where tf is ${DIZZY}`, tag: "asa" }]),
  her("what did u do to her", [{ from: K, to: "asa where is that", asa: "idk i made it up" }, { from: J, to: "what did u do to her..." }], { screenshot: true }),
  her("what did you do to asa", [{ from: K, to: "asa where is that", asa: "idk i made it up" }, { from: J, to: "ramon what did you do to asa" }]),
  her("tagged whats wrong with her", [{ from: K, to: "asa where is that", asa: "idk i made it up" }, { from: J, to: "whats wrong with her", tag: "asa" }], { mayStayQuiet: false }),
  her("replied what did u do", [{ from: K, to: "asa where is that", asa: "idk i made it up" }, { from: J, to: "ramon what did u do to her", reply: true }], { mayStayQuiet: false }),
  her("is she ok", [{ from: K, to: "asa where is that", asa: "idk i made it up" }, { from: J, to: "is she ok", reply: true }], { mayStayQuiet: false }),
  her("someone else is her", [{ from: K, say: "my sister crashed the car" }, { from: J, to: "asa what should he say to her" }], { mustNot: /\bif i['’]?m\b/i, maxWords: 30, mayStayQuiet: false })
];
