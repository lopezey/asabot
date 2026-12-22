/**
 * Where the waiting time goes on a server without a graphics card: reading the prompt, or writing.
 * Sends what a busy minute in the chat sends (replies, with the short yes/no checks in between)
 * and shows how long each took.
 *
 *   npm run speed-test
 *
 * Uses OLLAMA_URL and OLLAMA_MODEL. Nothing personal: made-up messages only.
 */
import { ollama, numCtx } from "../src/local.ts";
import { textSystemPrompt, talksToHerPrompt, casualAngle, weirdMood } from "../src/policy.ts";
import { CONVERSATION_NOTE } from "../src/conversation.ts";

const model = process.env.OLLAMA_MODEL!;
type M = { role: string; content: string };
const turn = (speaker: string, said: string): M => ({ role: "user", content: JSON.stringify({ speaker, said }) });

async function ask(what: string, messages: M[], maxTokens: number) {
  const started = performance.now();
  const r = await fetch(ollama + "/api/chat", {
    method: "POST",
    body: JSON.stringify({ model, messages, stream: false, think: false, keep_alive: "20m", options: { temperature: 0, num_predict: maxTokens, num_ctx: numCtx } })
  });
  const d = await r.json() as Record<string, number>;
  const s = (ns: number) => ((ns || 0) / 1e9).toFixed(1).padStart(5) + "s";
  console.log(`${what.padEnd(34)} total ${((performance.now() - started) / 1000).toFixed(1).padStart(5)}s | read ${String(d.prompt_eval_count).padStart(4)} tokens ${s(d.prompt_eval_duration!)} | wrote ${String(d.eval_count).padStart(3)} ${s(d.eval_duration!)} | load ${s(d.load_duration!)}`);
}
const reply = (said: string, history: M[]) => {
  const system = textSystemPrompt("Asa", false, said, weirdMood(said, [])) + CONVERSATION_NOTE + casualAngle(said, 0.5);
  return [{ role: "system", content: system }, ...history, turn("kev", said)];
};
const chat = [turn("Dizzy", "anyone on tonight"), turn("Juno", "maybe later, still at work"), turn("kev", "bet")];
const q = talksToHerPrompt([{ speaker: "Dizzy", text: "anyone on tonight", own: false }], { speaker: "kev", text: "asa is so slow today", own: false }, "Asa");
const check = [{ role: "system", content: q.system }, { role: "user", content: q.user }];

await ask("first reply after starting", reply("asa whats good", chat), 40);
const ps = await fetch(ollama + "/api/ps").then(r => r.json()) as { models: { size_vram: number }[] };
console.log(ps.models[0]!.size_vram ? "(on a graphics card)" : "(on the CPU only)");
await ask("next reply", reply("i just got a new keyboard", chat), 40);
await ask("same chat, one line later", reply("that was lag i swear", [...chat, turn("Juno", "lol")]), 40);
await ask("yes/no check", check, 5);
await ask("reply right after a check", reply("im so tired bro", chat), 40);
await ask("yes/no check", check, 5);
await ask("reply right after a check", reply("asa rate my new setup", chat), 40);
