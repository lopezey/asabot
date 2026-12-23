/** A second set of everyday messages, written after the fixes and kept to check them. Run with reply-test --file. */
import type { Scenario } from "./reply-scenarios.ts";
const R = "Ramón", K = "kev 2026", D = "Dizzy", J = "Juno";
const s = (name: string, steps: Scenario["steps"], more: Partial<Scenario> = {}): Scenario => ({ name, group: "question", maxWords: 80, steps, ...more });
export const scenarios: Scenario[] = [
  // Has a right answer
  s("discount", [{ from: J, to: "asa jacket is 80 but 25% off how much is it" }]),
  s("gas split", [{ from: K, to: "asa gas was 64 and theres 5 of us how much each" }]),
  s("bat and ball", [{ from: R, to: "asa a bat and ball cost 1.10 total and the bat costs 1 dollar more than the ball how much is the ball" }]),
  s("time zone sum", [{ from: D, to: "asa if the raid starts at 9 and takes 2 and a half hours when are we done" }]),
  s("race puzzle", [{ from: K, to: "asa if u pass the person in 2nd place what place are u in" }]),
  s("capital", [{ from: R, to: "asa whats the capital of australia" }]),
  s("who can make it", [{ from: J, say: "friday or saturday for the cookout" }, { from: R, say: "im out of town friday" }, { from: J, to: "asa so which day" }]),
  s("cheaper option", [{ from: D, say: "the 2 pack is 7 bucks and the single is 4" }, { from: D, to: "asa which one should i get if i need 2" }]),
  s("whose turn", [{ from: K, say: "i bought last time" }, { from: D, say: "i bought the time before that" }, { from: K, to: "asa who should buy pizza tonight me dizzy or juno" }]),
  // Wants help
  s("wet phone", [{ from: J, to: "asa i dropped my phone in the toilet what do i do" }]),
  s("wifi", [{ from: K, to: "asa my wifi keeps dropping every night" }]),
  s("burnt pan", [{ from: R, to: "asa how do i get burnt rice off a pan" }]),
  s("cant sleep", [{ from: D, to: "asa i cant fall asleep any tips" }]),
  s("minecraft", [{ from: J, to: "asa how do i find diamonds in minecraft" }]),
  s("late text", [{ from: K, to: "asa how do i tell my boss im gonna be late" }]),
  s("why sky", [{ from: R, to: "asa why is the sky blue" }]),
  // Gets the joke
  s("time flies", [{ from: D, to: "asa i used to hate facial hair but then it grew on me" }]),
  s("bar horse", [{ from: K, to: "asa a horse walks into a bar and the bartender says why the long face" }]),
  s("atoms", [{ from: R, to: "asa why dont scientists trust atoms" }]),
  s("shall not pass", [{ from: J, to: "asa you shall not pass" }]),
  s("winter", [{ from: R, to: "asa winter is coming" }]),
  s("sarcastic tip", [{ from: J, to: "asa great idea telling me to cut my own bangs i look like lord farquaad now" }]),
  // Moments
  s("got the job", [{ from: J, to: "asa i got the job!!" }]),
  s("passed", [{ from: K, to: "asa i finally passed my driving test" }]),
  s("lost carry", [{ from: D, to: "asa i went 30-4 and we still lost" }]),
  s("shes wrong", [{ from: R, to: "asa what year did minecraft come out", asa: "2015" }, { from: R, to: "it was 2011", reply: true }]),
  s("did it anyway", [{ from: D, to: "asa should i eat gas station sushi", asa: "absolutely not" }, { from: D, to: "i already did", reply: true }]),
  s("nice one", [{ from: K, to: "asa ur actually hilarious today" }]),
  // Ordinary chat that must stay ordinary
  s("work story", [{ from: R, to: "asa some guy at work microwaved fish again" }]),
  s("just woke up", [{ from: J, to: "asa i just woke up its 3pm" }]),
  s("hungry", [{ from: D, to: "asa im starving" }]),
  s("how are you", [{ from: K, to: "asa how are u today" }])
];
