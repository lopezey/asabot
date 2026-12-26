/**
 * How long a worked-out answer takes to start on a call, and what it would take on a server without
 * a graphics card (about 60 prompt tokens a second read, 9 written; READ_SPEED and WRITE_SPEED change that).
 *
 *   npm run answer-speed
 */
import { chatReply, ollama, stream } from "../src/local.ts";
import type { Turn } from "../src/surfaces.ts";
import { workedPhrases } from "../src/worked.ts";

const READ = Number(process.env.READ_SPEED) || 60, WRITE = Number(process.env.WRITE_SPEED) || 9;
const cases: { say: string; before?: string[]; must: RegExp }[] = [
  { say: "Asa, split $87.50 between four of us with a 20% tip.", must: /26(?:\.25| dollars and 25)/ },
  { say: "Asa, what's 18% tip on 64?", must: /11(?:\.52| dollars and 52)/ },
  { say: "Asa, which one then?", before: ["Juno: movie at 8 or 10?", "Dizzy: I work till 9."], must: /\b10\b/ },
  { say: "Asa, how do I find diamonds in Minecraft?", must: /negative (?:5|6)\d/i },
  { say: "Asa, what should I build on Vindicta in Deadlock?", must: /high.velocity|sharpshooter|opening rounds|extra charge|rapid recharge/i },
  { say: "Asa, how do I counter Haze in Deadlock?", must: /graves|paige|seven|rat king|battle vest|indomitable/i },
  { say: "Asa, I put way too much salt in my soup.", must: /water|broth|potato|lemon|vinegar|stock|dilut|cream|acid/i },
  { say: "Asa, a bat and ball cost $1.10 total and the bat costs a dollar more than the ball, how much is the ball?", must: /\b(?:5|five) cents/i },
  { say: "Asa, why is the sky blue?", must: /scatter|blue light/i },
  { say: "Asa, my PC keeps shutting off when I play games, what do I check first?", must: /heat|temp|power|psu|fan|dust/i }
];
// Every call to her model, with what it read and wrote.
type Call = { system: string; user: string; read: number; wrote: number; ms: number };
let calls: Call[] = [];
const real = globalThis.fetch, seen: string[] = [];
globalThis.fetch = async (url, init) => {
  if (!String(url).startsWith(ollama + "/api/chat")) return real(url, init);
  const started = performance.now(), body = JSON.parse(String(init!.body)), r = await real(url, init);
  const text = body.messages.map((m: { content: string }) => m.content).join("\n");
  // Only what changed since a prompt it already read has to be read again.
  const shared = Math.max(0, ...seen.map(s => { let i = 0; while (i < s.length && s[i] === text[i]) i++; return i; }));
  seen.push(text);
  const call = { system: body.messages[0].content, user: text, read: 0, wrote: 0, ms: 0 };
  calls.push(call);
  const done = (last: any) => { call.read = Math.round((last.prompt_eval_count || 0) * (text.length - shared) / text.length); call.wrote = last.eval_count || 0; call.ms = performance.now() - started; };
  if (!body.stream) { const j = await r.json(); done(j); return new Response(JSON.stringify(j)); }
  const [a, b] = r.body!.tee();
  void new Response(b).text().then(t => done(JSON.parse(t.trim().split("\n").at(-1)!))).catch(() => {});
  return new Response(a);
};
const ask = (system: string, user: string, heat?: number, max?: number) => chatReply([{ role: "system", content: system }, { role: "user", content: user }], AbortSignal.timeout(120_000), false, heat, max);
await ask("Say hi.", "hi", 0, 2);
const tries = Number(process.argv[2]) || 2;
let ok = 0, all = 0, est = 0, ms = 0;
for (let t = 0; t < tries; t++) for (const c of cases) {
  calls = [];
  const lines = (c.before || []).map(l => ({ speaker: l.split(": ")[0]!, text: l.split(": ")[1]!, own: false }));
  const turn: Turn = { name: "Asa", speaker: "kev", said: c.say, recent: [], opinions: [] };
  const started = performance.now();
  const said: string[] = [];
  let first = 0;
  for await (const phrase of workedPhrases(turn, lines, {}, ask, (system, user, heat) => stream([{ role: "system", content: system }, { role: "user", content: user }], AbortSignal.timeout(120_000), heat, 200), async () => [])) { first ||= performance.now(); said.push(phrase); }
  await new Promise(r => setTimeout(r, 20)); // the last count
  const took = (first || performance.now()) - started, whole = calls.reduce((n, x) => n + x.ms, 0), last = calls.at(-1), text = said.join(" "), good = c.must.test(text);
  // The last call only counts up to her first phrase.
  const spoken = last && said.length ? Math.max(0, (text.length - said[0]!.length) / Math.max(1, text.length)) * Math.min(last.wrote, text.length / 4) : 0;
  const elsewhere = Math.max(0, took - whole);
  const wait = calls.reduce((n, x) => n + x.read / READ + x.wrote / WRITE, 0) - spoken / WRITE + elsewhere / 1000;
  all++; if (good) ok++; if (t || tries === 1) { est += wait; ms += took; }
  console.log(`${good ? "ok   " : "WRONG"} here ${(took / 1000).toFixed(1).padStart(4)}s | server ~${wait.toFixed(0).padStart(3)}s | ${calls.map(x => `read ${x.read} wrote ${x.wrote}`).join(", ")}${elsewhere > 300 ? `, looked up ${(elsewhere / 1000).toFixed(1)}s` : ""}\n        ${c.say}\n        -> ${text}`);
}
const n = tries === 1 ? cases.length : cases.length * (tries - 1);
console.log(`\n${ok}/${all} right. Average before she can start: ${(ms / n / 1000).toFixed(1)}s here, ~${(est / n).toFixed(0)}s on the server`);
