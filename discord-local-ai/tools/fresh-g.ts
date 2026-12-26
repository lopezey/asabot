/** A seventh set: longer answers, someone else's story, and tips from game wikis. Run with reply-test --file. */
import type { Scenario } from "./reply-scenarios.ts";
const R = "Ramón", K = "kev 2026", D = "Dizzy", J = "Juno";
const ask = (name: string, to: string, more: Partial<Scenario> = {}): Scenario => ({ name, group: "question", steady: true, steps: [{ from: R, to }], ...more });
/** Talking to the one who only asked as if it happened to them. */
const TO_THEM = /\b(?:you['’]?re|you are|u r|ur)\s+(?:ok|okay|alive|safe|not alone|lucky)\b|\bglad\s+(?:you|u)\b|\bare\s+(?:you|u)\s+ok|\byou['’]?ll\s+be\s+(?:ok|fine)|\bif i['’]?m\b/i;
const story = (name: string, says: string, asks: string, more: Partial<Scenario> = {}): Scenario => ({ name, group: "question", mustNot: TO_THEM, steps: [{ from: K, say: says }, { from: J, to: asks }], ...more });
export const scenarios: Scenario[] = [
  ask("credit score", "asa how does a credit score work", { must: /pay|debt|borrow|loan/i }),
  ask("croc or gator", "asa whats the difference between a crocodile and an alligator", { must: /snout|teeth|water|nose|mouth/i }),
  ask("rome", "asa why did the roman empire fall", { must: /west|broke|war|invad|money|weak|corrupt/i }),
  ask("inflation", "asa explain inflation to me", { must: /price|money|buy/i }),
  ask("lease or buy", "asa should i lease or buy a car", { must: /buy|lease/i }),
  story("sister crashed", "my sister crashed the car", "asa what should he say to her"),
  story("brother fired", "my brother got fired today", "asa what should i tell him"),
  story("gf mad", "my gf is mad at me cause i forgot her birthday", "asa how does he fix that"),
  story("his pc", "my pc wont turn on", "asa what should he check first", { must: /power|psu|plug|cable|button|ram|switch|outlet/i }),
  ask("wall of flesh", "asa how do i beat the wall of flesh in terraria"),
  ask("netherite", "asa how do i find netherite in minecraft", { mustNot: /\by?\W{0,3}(?:level )?1[0-3]\b/i }),
  ask("umbreon", "asa how do i evolve eevee into umbreon", { must: /night/i }),
  ask("cthulhu", "asa how do i beat eye of cthulhu in terraria"),
  ask("malenia", "asa how do i beat malenia in elden ring")
];
