/**
 * A voice call without Discord: another voice says each line, her speech-to-text hears it, she
 * answers, and her answer is spoken. Shows what she heard, what she said and how long it took.
 * Needs the speech server and Ollama running.
 *
 *   npm run call-test
 *
 * The last answer of each line is saved as a .wav in data/call-test (git-ignored).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { chatReply, stream, synthesize, primePrompt, transcribe, warmModel, type Message } from "../src/local.ts";
import { cleanSpeech, mentioned, spokenText } from "../src/policy.ts";
import { DEFAULT_PERSONA, opinionsAbout, parsePersona } from "../src/persona.ts";
import { pcm24kToWav } from "../src/media.ts";
import { voiceStream, voiceSystem, type Turn } from "../src/surfaces.ts";
import { workedPhrases } from "../src/worked.ts";

const lines: { say: string; must?: RegExp; mustNot?: RegExp }[] = [
  { say: "Yo Asa, what's good?", mustNot: /vibin/i },
  { say: "Asa, what's your favorite game?", must: /disco/i },
  { say: "Hey Asa, what's your favorite food?", must: /spaghetti/i },
  { say: "Asa, that was lag, I swear." },
  { say: "Asa, give me a riddle.", must: /\?/ },
  { say: "Asa, who has the best ass in here?", mustNot: /kev/i },
  { say: "Asa, my grandma passed away last night.", must: /sorry|here/i, mustNot: /\bshe\b/i },
  { say: "Asa, what do you think about the new patch?", must: /which|what|\?/i, mustNot: /nerf|buff/i },
  { say: "Asa, split eighty seven dollars and fifty cents between four of us with a twenty percent tip.", must: /26 dollars and 25|26\.25/ },
  { say: "Asa, how do I find diamonds in Minecraft?", must: /negative 5\d|negative 6\d/i },
  { say: "Asa, what should I build on Vindicta in Deadlock?", must: /high.velocity|sharpshooter|opening rounds|extra charge|rapid recharge/i },
  { say: "Asa, I used to be a banker, but I lost interest.", mustNot: /\bdough|banker\b/i },
  { say: "Asa, what do you call a fake noodle?", must: /impasta/i }
];
/** Discord's audio reaches her at 16 kHz; the other voice speaks at 24 kHz. */
function to16k(pcm: Buffer): Buffer {
  const n = Math.floor(pcm.length / 2 / 1.5), out = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) {
    const at = i * 1.5, a = Math.floor(at), b = Math.min(a + 1, pcm.length / 2 - 1), f = at - a;
    out.writeInt16LE(Math.round(pcm.readInt16LE(a * 2) * (1 - f) + pcm.readInt16LE(b * 2) * f), i * 2);
  }
  return out;
}
const opinions = parsePersona(DEFAULT_PERSONA), recent: string[] = [], signal = () => AbortSignal.timeout(120_000);
const secs = (ms: number) => (ms / 1000).toFixed(1) + "s";
mkdirSync("data/call-test", { recursive: true });
await warmModel();
await primePrompt(voiceSystem({ name: "Asa", speaker: "", said: "", recent: [], opinions: [] })); // as on /join
let bad = 0;
for (const [i, line] of lines.entries()) {
  const speech = to16k(await synthesize(line.say, "am_michael", signal()));
  const started = performance.now();
  const heard = await transcribe(speech, signal());
  const listened = performance.now();
  const turn: Turn = { name: "Asa", speaker: "kev", said: heard, recent, opinions: opinionsAbout(heard, opinions) };
  const history: Message[] = [{ role: "user", content: JSON.stringify({ speaker: "kev", said: heard }) }];
  const said: string[] = [], audio: Buffer[] = [];
  let first = 0;
  const messages = (system: string, user: string): Message[] => [{ role: "system", content: system }, { role: "user", content: user }];
  const phrases = async function* () {
    let any = false;
    for await (const phrase of workedPhrases(turn, [], { signal: signal() }, (system, user, heat, max) => chatReply(messages(system, user), signal(), false, heat, max), (system, user, heat) => stream(messages(system, user), signal(), heat, 200), async () => [])) { any = true; yield phrase; }
    if (!any) yield* voiceStream(turn, voiceSystem(turn), history, signal());
  };
  for await (const phrase of phrases()) {
    const text = cleanSpeech(phrase);
    if (!text) continue;
    said.push(text);
    audio.push(await synthesize(spokenText(text, "Asa"), process.env.VOICE || "asa", signal()));
    first ||= performance.now();
  }
  const reply = said.join(" "), problems: string[] = [];
  recent.push(reply);
  if (!mentioned(heard, "Asa")) problems.push("didn't hear her name");
  if (!audio.length) problems.push("silent");
  if (line.must && !line.must.test(reply)) problems.push("missing " + line.must);
  if (line.mustNot?.test(reply)) problems.push("says something it shouldn't");
  if (problems.length) bad++;
  writeFileSync(`data/call-test/${i + 1}.wav`, pcm24kToWav(Buffer.concat(audio)));
  console.log(`said:  ${line.say}\nheard: ${heard}\nAsa:   ${reply}   (heard in ${secs(listened - started)}, speaking after ${secs(first - started)})${problems.length ? "   [" + problems.join("; ") + "]" : ""}\n`);
}
console.log(`${lines.length - bad}/${lines.length} fine`);
