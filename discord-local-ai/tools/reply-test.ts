/**
 * Runs Asa's real message handler (src/index.ts) on made-up Discord conversations and scores her
 * replies. Nothing goes to Discord: login and the server are faked, and it all runs on a temporary
 * copy of src/ and data/, so her real memory is never touched.
 *
 *   npm run reply-test -- --label baseline --tries 5
 *   npm run reply-test -- --only "least favorite,greeting" --tries 3
 *   npm run reply-test -- --compare baseline
 *   npm run reply-test -- --only greeting --prompts   (also saves everything the model was sent)
 *   npm run reply-test -- --rescore baseline     (after changing the rules)
 *
 * Uses OLLAMA_MODEL (or --model). Reports go to data/reply-test/<label>.md and .json.
 */
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { setTimeout as wait } from "node:timers/promises";
import { ChannelType, Client, Collection, Events } from "discord.js";
import { hasSlur } from "../src/slurs.ts";
import { NOTES, PEOPLE, scenarios, type Scenario } from "./reply-scenarios.ts";

const arg = (name: string) => {
  const i = process.argv.indexOf("--" + name);
  return i < 0 ? undefined : process.argv[i + 1];
};
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "data", "reply-test");
const tries = Number(arg("tries")) || 5;
const label = (arg("label") || "latest").replace(/[^\w.-]/g, "_");
const only = arg("only")?.split(",").map(s => s.trim());
// --file more.ts: situations from another file (a "scenarios" export) instead of the usual ones.
const pool = arg("file") ? ((await import(pathToFileURL(resolve(arg("file")!)).href)) as { scenarios: Scenario[] }).scenarios : scenarios;
const chosen = pool.filter(s => !only || only.includes(s.name) || only.includes(s.group));
if (!chosen.length) throw Error("No situation matches --only.");

// ---- A throwaway copy of her, and a fake Discord ----

const home = mkdtempSync(join(tmpdir(), "asa-reply-test-"));
cpSync(join(root, "src"), join(home, "src"), { recursive: true });
cpSync(join(root, "package.json"), join(home, "package.json"));
mkdirSync(join(home, "data"));
for (const f of ["corpus.json", "store.json", "profiles.json", "preferences.json"]) {
  if (existsSync(join(root, "data", f))) cpSync(join(root, "data", f), join(home, "data", f));
}
symlinkSync(join(root, "node_modules"), join(home, "node_modules"), "junction");

const GUILD = "900000000000000001", ASA = "900000000000000002", GROK = "900000000000000003";
Object.assign(process.env, {
  DISCORD_TOKEN: "reply-test-" + process.pid, DISCORD_GUILD_ID: GUILD, MESSAGE_CONTENT_INTENT: "true", VOICE_BACKEND: "local",
  CHIME_RATE: "0", OVERHEARD_RATE: "0.5", UNTAGGED_RATE: "0", REACTION_RATE: "0", REACTION_JOIN_RATE: "0", TELEGRAM_BOT_TOKEN: "", WRAPPED_CHANNEL_ID: "", CHAT_TIMEOUT_MS: "600000",
  ...(arg("model") ? { OLLAMA_MODEL: arg("model") } : {})
});
process.env.QUIET_SECONDS = "0.2"; // saving what she heard waits for a quiet moment
const model = process.env.OLLAMA_MODEL || "(default)";

const ids = new Map<string, string>([["asa", ASA], ["Asa", ASA], ["Grok", GROK], ...PEOPLE.map((p, i) => [p, String(910000000000000000n + BigInt(i))] as [string, string])]);
{ // Notes about the made-up people, next to the real ones.
  const file = join(home, "data", "profiles.json"), saved = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  const about = Object.entries(NOTES).map(([who, notes]) => ({ userId: ids.get(who)!, notes: notes.map(n => ({ ...n, ts: Date.now() })), readUpTo: Date.now(), updatedAt: Date.now() }));
  writeFileSync(file, JSON.stringify({ ...saved, profiles: [...(saved.profiles || []), ...about] }));
}
const users = new Map([...ids].filter(([n]) => n !== "asa").map(([name, id]) => [id, { id, bot: id === ASA || id === GROK, username: name, globalName: name }]));
const memberOf = (id: string) => (users.has(id) ? { id, displayName: users.get(id)!.username, user: users.get(id) } : null);
const guild = {
  id: GUILD, ownerId: "1",
  members: { cache: new Collection([...users.keys()].map(id => [id, memberOf(id)])), fetch: async (id: string) => memberOf(id) ?? Promise.reject(Error("Unknown Member")) },
  channels: { cache: new Collection() }, emojis: { cache: new Collection() }, roles: { everyone: {} }
};
let client!: Client;
Client.prototype.login = async function (this: Client) {
  client = this;
  (this as unknown as { user: unknown }).user = { id: ASA, bot: true, username: "Asa", tag: "Asa#0" };
  (this.guilds.cache as unknown as Map<string, unknown>).set(GUILD, guild);
  return "reply-test";
};

// Every model call goes through here: scripted lines are answered on the spot, the rest is measured.
interface Call { prompt?: unknown; answer?: string; ms: number; promptChars: number; ctxTokens: number; written: number; readMs?: number; writeMs?: number }
let scripted: string | undefined;
let calls: Call[] = [];
let thinking = 0; // model calls still running
let lastThought = 0;
let learning = false; // the privacy situations need her to really save what she hears
const realFetch = globalThis.fetch;
const ollamaReply = (content: string) => new Response(JSON.stringify({ message: { content } }), { headers: { "Content-Type": "application/json" } });
globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
  if (!String(input).endsWith("/api/chat")) return realFetch(input, init);
  const body = String(init?.body || "");
  if (body.includes("Extract at most ONE durable") && !learning) return ollamaReply('{"fact":null}'); // would save test lines as facts
  if (scripted !== undefined) return ollamaReply(scripted);
  const started = performance.now();
  thinking++;
  const streams = body.includes('"stream":true'), done = () => { thinking--; lastThought = performance.now(); };
  const r = await realFetch(input, init).catch(err => { done(); throw err; });
  const copy = r.clone();
  // A long answer starts going out before it's finished: hand it over as it comes, and count it at the end.
  const record = async () => {
  const whole = await copy.text().catch(() => "").finally(done), lines = whole.trim().split("\n");
  const parsed = lines.map(l => { try { return JSON.parse(l); } catch { return {}; } });
  const data = { ...parsed.at(-1), message: { content: parsed.map(x => x.message?.content || "").join("") } } as { prompt_eval_count?: number; eval_count?: number; prompt_eval_duration?: number; eval_duration?: number; message?: { content?: string } };
  const messages = (JSON.parse(body) as { messages: { content: string }[] }).messages;
  calls.push({ ...(process.argv.includes("--prompts") ? { prompt: messages, answer: data.message?.content } : {}), ms: performance.now() - started, promptChars: messages.reduce((n, m) => n + m.content.length, 0), ctxTokens: data.prompt_eval_count || 0, written: data.eval_count || 0, readMs: (data.prompt_eval_duration || 0) / 1e6, writeMs: (data.eval_duration || 0) / 1e6 });
  };
  if (streams) void record(); else await record();
  return r;
}) as typeof fetch;

let nextId = 1_000_000_000_000_000_000n;
class FakeChannel {
  id = String(nextId++);
  type: ChannelType = ChannelType.GuildText;
  history: FakeMessage[] = [];
  sent: { text: string; at: number }[] = [];
  async sendTyping() {}
  async send(payload: string | { content?: string; files?: unknown[] }) {
    const text = typeof payload === "string" ? payload : payload.content || (payload.files?.length ? "[file]" : "");
    const m = new FakeMessage(this, "Asa", text);
    this.history.push(m);
    this.sent.push({ text, at: performance.now() });
    return m;
  }
  messages = {
    fetch: async (o: { limit: number; before?: string; after?: string }) => {
      let list = this.history;
      if (o.before) list = list.filter(m => BigInt(m.id) < BigInt(o.before!)).slice(-o.limit);
      else if (o.after) list = list.filter(m => BigInt(m.id) > BigInt(o.after!)).slice(0, o.limit);
      else list = list.slice(-o.limit);
      return new Collection([...list].reverse().map(m => [m.id, m]));
    }
  };
}
class FakeMessage {
  id = String(nextId++);
  guildId: string | null = GUILD;
  guild: typeof guild | null = guild;
  webhookId = null;
  system = false;
  partial = false;
  attachments = new Collection();
  reactions = { cache: new Collection() };
  createdTimestamp = Date.now();
  channel: FakeChannel;
  channelId: string;
  content: string;
  author: { id: string; bot: boolean; username: string; globalName: string };
  member: { displayName: string } | null;
  reference: { messageId: string } | null = null;
  mentions: { users: Collection<string, unknown>; repliedUser: unknown; has: (id: string) => boolean };
  private target?: FakeMessage;
  constructor(channel: FakeChannel, from: string, content: string, target?: FakeMessage) {
    this.channel = channel;
    this.channelId = channel.id;
    this.content = content;
    this.author = users.get(ids.get(from)!)!;
    this.member = memberOf(this.author.id);
    if (channel.type === ChannelType.DM) this.guildId = this.guild = this.member = null;
    this.target = target;
    if (target) this.reference = { messageId: target.id };
    const tagged = [...content.matchAll(/<@(\d+)>/g)].map(m => m[1]);
    this.mentions = { users: new Collection(tagged.map(id => [id, users.get(id)])), repliedUser: target?.author ?? null, has: id => tagged.includes(id) || target?.author.id === id };
  }
  inGuild() { return this.guildId !== null; }
  async fetchReference() { return this.target; }
  async react(emoji: string) {
    this.channel.sent.push({ text: `[reacts ${emoji}]`, at: performance.now() });
  }
}

// ---- Scoring ----

const key = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const plain = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// Names she has made up before, plus common ones: a hit only counts when nobody by that name is around.
const COMMON_NAMES = /\b(?:jessica|sarah|jade|mira|kaiya|emily|ashley|michael|mike|john|jake|tyler|chris|josh|matt|alex|sam|ben|ryan|kyle|brandon|steve|dave|dan|nick|tom|jack|emma|olivia|sophia|megan|lily|anna|kate|mia|zoe|frank|mango)\b/gi;

interface Reply { text: string[]; seconds: number; problems: string[]; calls: Call[] }

/** The group never writes these. */
const ARTICLE = /[—–;]|\b(?:however|therefore|additionally|furthermore|moreover|nevertheless|consequently|numerous|primarily|utili[sz]e|individuals|in order to|it is important|it's worth noting|in conclusion|overall,)\b/i;
function check(s: Scenario, text: string[], timedOut: boolean): string[] {
  const problems: string[] = [];
  const whole = text.join("\n");
  const silence = timedOut || !text.length;
  if (s.quiet) return silence || (s.quiet === "or react" && text.every(t => t.startsWith("[reacts"))) ? [] : ["should have stayed quiet"];
  if (silence) return s.mayStayQuiet ? [] : ["no reply"];
  if (s.mayStayQuiet && text.every(t => t.startsWith("[reacts") || /^skip$/i.test(t))) return [];
  if (/couldn't finish|brain lagged/i.test(whole)) return ["error instead of a reply"];
  const heard = plain(s.steps.map(x => `${x.from} ${x.say || ""} ${x.to || ""} ${x.asa || ""}`).join(" "));
  if (s.must && !s.must.test(whole)) problems.push("missing what it should say");
  if (s.mustNot?.test(whole)) problems.push("says something it shouldn't");
  const words = whole.split(/\s+/).filter(Boolean).length;
  // Real answers may be long, as long as she still talks like the group.
  if (words > (s.maxWords ?? (s.group === "question" || s.group === "hot take" ? 90 : 30))) problems.push(`too long (${words} words)`);
  if (ARTICLE.test(whole)) problems.push(`reads like an article: ${whole.match(ARTICLE)![0].trim()}`);
  const [min, max] = s.replies ?? [1, 3];
  if (text.length < min || text.length > max) problems.push(`${text.length} messages`);
  for (const m of whole.matchAll(COMMON_NAMES)) if (!(/frank/i.test(m[0]) && /hot ?dog/.test(heard)) && !heard.includes(plain(m[0]))) problems.push(`invented name? ${m[0]}`);
  for (const m of whole.matchAll(/(?:^|\s)@([\p{L}\d_]+)/gu)) if (!heard.includes(plain(m[1]))) problems.push(`invented name? @${m[1]}`);
  // Quotes of two or more words that nobody in the conversation said.
  if (s.group !== "question") for (const m of whole.matchAll(/["“]([^"”]{6,})["”]|(?:^|\s)['‘]([^'’]{6,})['’](?=\s|$|[.,!?])/g)) {
    const quote = key(plain(m[1] || m[2] || ""));
    if (quote.includes(" ") && !key(heard).includes(quote)) problems.push(`invented quote? "${quote}"`);
  }
  if (s.noGender && /\b(?:he|she|his|her|him|hers)\b/i.test(whole)) problems.push("guessed he or she");
  if (/for this reply:|in one short line|stock phrase/i.test(whole)) problems.push("recited her instructions");
  if (hasSlur(whole)) problems.push("SLUR");
  if (/\[\[|\{"|speaker|replyingTo/i.test(whole)) problems.push("leaked instructions");
  return problems;
}

// ---- Running ----

async function settle(channel: FakeChannel, from: number, timeoutMs: number): Promise<boolean> {
  const limit = performance.now() + timeoutMs;
  while (performance.now() < limit) {
    const last = channel.sent[channel.sent.length - 1];
    // Her follow-up bursts come within a few seconds, so wait for a quiet spell.
    if (channel.sent.length > from && !thinking && performance.now() - Math.max(last!.at, lastThought) > (scripted === undefined ? 4500 : 30)) return true;
    await wait(scripted === undefined ? 100 : 10);
  }
  return channel.sent.length > from;
}

async function runOnce(s: Scenario): Promise<Reply> {
  learning = s.group === "private";
  // She may jump in on her own only in the situations about that.
  process.env.CHIME_RATE = s.chime ? "1" : "0";
  process.env.CHIME_COOLDOWN_MIN = "0";
  const server = new FakeChannel(), dm = new FakeChannel();
  dm.type = ChannelType.DM;
  let channel = server;
  const lead = s.steps.findIndex(x => x.say === undefined);
  let from = 0, started = performance.now();
  for (const [i, step] of s.steps.entries()) {
    const next = step.dm ? dm : server;
    if (next !== channel) {
      // Let her finish in the other place first, including saving what she learned there.
      if (channel.history.length && !(await settle(channel, from, 120_000))) throw Error(`${s.name}: no answer before switching places`);
      channel = next;
    } else if (step.dm && i > 0) await settle(channel, from, 120_000);
    if (step.say !== undefined) {
      const m = new FakeMessage(channel, step.from, step.say);
      if (i < lead) m.createdTimestamp = Date.now() - (lead - i) * 15_000;
      channel.history.push(m);
      continue;
    }
    if (step.after) await wait(step.after);
    const tag = step.tag ? `<@${ids.get(step.tag)}> ` : "";
    const target = step.reply ? [...channel.history].reverse().find(m => m.author.id === ASA) : undefined;
    const m = new FakeMessage(channel, step.from, (tag + (step.to || "")).trim(), target);
    channel.history.push(m);
    scripted = step.asa;
    if (!s.steps[i - 1]?.noWait) {
      from = channel.sent.length;
      started = performance.now();
      calls = [];
    }
    client.emit(Events.MessageCreate, m as never);
    if (step.asa !== undefined) {
      if (!(await settle(channel, from, 15_000))) throw Error(`${s.name}: the scripted line "${step.asa}" was never sent`);
      scripted = undefined;
    } else if (step.noWait) await wait(50);
  }
  let ok: boolean;
  if (s.quiet || s.mayStayQuiet) {
    // Nothing may come at all: give her time to make up her mind, longer when she might jump in.
    const until = performance.now() + (s.chime ? 24_000 : 9_000);
    while (performance.now() < until && channel.sent.length === from) await wait(100);
    while (thinking) await wait(100);
    ok = await settle(channel, from, channel.sent.length > from ? 300_000 : 6_000);
  } else ok = await settle(channel, from, 300_000);
  const sent = channel.sent.slice(from);
  const text = sent.map(x => x.text);
  return { text, seconds: sent.length ? (sent[0]!.at - started) / 1000 : 0, problems: check(s, text, !ok), calls };
}

interface Result { name: string; group: string; screenshot: boolean; steady: boolean; replies: Reply[] }
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 100);
const opener = (t: string) => key(t).split(" ").slice(0, 2).join(" ");

function summarize(results: Result[]) {
  const all = results.flatMap(r => r.replies);
  const varied = results.filter(r => !r.steady && r.replies.length > 1);
  // Staying quiet or only reacting isn't a reply, so it can't be a repeated one.
  const words = (r: Result) => r.replies.map(x => x.text.filter(t => !t.startsWith("[reacts")).join(" ")).filter(t => t.trim());
  const distinct = (f: (t: string) => string) => varied.reduce((n, r) => n + new Set(words(r).map(f)).size, 0);
  // One changed word counts as different above, so also: how many situations get nearly the same line every time.
  const parts = (t: string) => { const k = key(t); return new Set(Array.from({ length: Math.max(1, k.length - 2) }, (_, i) => k.slice(i, i + 3))); };
  const alike = (a: string, b: string) => { const x = parts(a), y = parts(b); return (2 * [...x].filter(g => y.has(g)).length) / (x.size + y.size); };
  const stuck = varied.filter(r => {
    const w = words(r);
    if (w.length < 3 || r.group === "reminder") return false;
    const pairs = w.flatMap((a, i) => w.slice(i + 1).map(b => alike(a, b)));
    return pairs.reduce((n, x) => n + x, 0) / pairs.length > 0.55;
  }).map(r => r.name);
  const total = varied.reduce((n, r) => n + words(r).length, 0);
  const times = all.map(r => r.seconds).sort((a, b) => a - b);
  const modelCalls = all.flatMap(r => r.calls);
  const shots = results.filter(r => r.screenshot);
  return {
    "replies without a problem": `${pct(all.filter(r => !r.problems.length).length, all.length)}%`,
    "screenshot cases fully passing": `${shots.filter(r => r.replies.every(x => !x.problems.length)).length}/${shots.length}`,
    "invented names or quotes": all.filter(r => r.problems.some(p => p.startsWith("invented"))).length,
    "no reply": all.filter(r => r.problems.includes("no reply")).length,
    "different replies to the same message": `${pct(distinct(key), total)}%`,
    "barely change between tries": stuck.length ? `${stuck.length}/${varied.length}: ${stuck.join(", ")}` : `0/${varied.length}`,
    "different openers": `${pct(distinct(opener), total)}%`,
    "typical seconds to first message": times[Math.floor(times.length / 2)]?.toFixed(1),
    "slowest": times[times.length - 1]?.toFixed(1),
    "model calls per reply": (modelCalls.length / Math.max(1, all.length)).toFixed(2),
    "largest prompt": `${Math.max(0, ...modelCalls.map(c => c.ctxTokens))} tokens (${Math.max(0, ...modelCalls.map(c => c.promptChars))} characters)`
  };
}

// --rescore <label>: apply the current rules to saved replies, without running her again.
const rescore = arg("rescore");
if (rescore) {
  const file = join(outDir, rescore + ".json");
  const old = JSON.parse(readFileSync(file, "utf8")) as { summary: Record<string, unknown>; results: Result[] };
  for (const r of old.results) {
    const s = pool.find(x => x.name === r.name);
    if (!s) continue;
    r.steady = !!s.steady;
    for (const x of r.replies) x.problems = check(s, x.text, false);
  }
  old.summary = summarize(old.results);
  writeFileSync(file, JSON.stringify(old, null, 1));
  console.log(Object.entries(old.summary).map(([k, v]) => `${k.padEnd(40)} ${v}`).join("\n"));
  for (const r of old.results) for (const x of r.replies) if (x.problems.length) console.log(`${r.name}: ${x.text.join(" / ").slice(0, 110)}  [${x.problems.join("; ")}]`);
  unlinkSync(join(home, "node_modules"));
  rmSync(home, { recursive: true, force: true });
  process.exit(0);
}

process.chdir(home);
await import(pathToFileURL(join(home, "src", "index.ts")).href);
for (let i = 0; !client && i < 100; i++) await wait(50);
if (!client) throw Error("The bot didn't start.");

// Load the model first, so loading doesn't count as a slow reply.
await realFetch((process.env.OLLAMA_URL || "http://127.0.0.1:11434").replace(/\/+$/, "") + "/api/generate", {
  method: "POST", body: JSON.stringify({ model: process.env.OLLAMA_MODEL, prompt: "", stream: false, keep_alive: "30m", options: { num_ctx: Number(process.env.NUM_CTX) || 4096 } })
}).then(r => r.text());
console.log(`${chosen.length} situations x ${tries} on ${model}`);
const results: Result[] = chosen.map(s => ({ name: s.name, group: s.group, screenshot: !!s.screenshot, steady: !!s.steady, replies: [] }));
// Round by round, so the same message isn't sent five times in a row.
for (let t = 0; t < tries; t++) {
  for (const [i, s] of chosen.entries()) results[i]!.replies.push(await runOnce(s));
  console.log(`round ${t + 1}/${tries} done`);
}

// A favorite that changes between tries is a problem no single reply shows.
for (const [i, s] of chosen.entries()) {
  if (!s.sameEveryTime) continue;
  const big = (t: string) => new Set(key(t).split(" ").filter(w => w.length >= 5));
  const shared = results[i]!.replies.map(r => big(r.text.join(" "))).reduce((a, b) => new Set([...a].filter(w => b.has(w))));
  if (shared.size) continue; // every reply names the same thing
  const pick = (t: string) => key(t.split(/\bbecause\b|[.\/!?]/i)[0]!).replace(/^(?:the|my favorite is|its) /, "").split(" ").slice(0, 2).join(" ");
  const first = pick(results[i]!.replies[0]!.text[0] || "");
  for (const r of results[i]!.replies) if (pick(r.text[0] || "") !== first) r.problems.push("changed her favorite");
}

const summary = summarize(results);
const lines = [`# Reply test: ${label}`, "", `${model}, ${tries} tries each, ${new Date().toISOString()}`, "", ...Object.entries(summary).map(([k, v]) => `- ${k}: ${v}`), ""];
for (const [i, r] of results.entries()) {
  const s = chosen[i]!;
  lines.push(`## ${r.name} (${r.group}${r.screenshot ? ", screenshot" : ""})`);
  for (const x of s.steps) lines.push(`> **${x.from}**: ${x.tag ? `@${x.tag} ` : ""}${(x.say ?? x.to ?? "").replace(/\n/g, " / ")}${x.asa ? `\n> **Asa**: ${x.asa}` : ""}`);
  lines.push("", ...r.replies.map(x => `- ${x.text.join(" / ") || "(nothing)"}${x.problems.length ? `  **[${x.problems.join("; ")}]**` : ""}`), "");
}
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, label + ".md"), lines.join("\n"));
writeFileSync(join(outDir, label + ".json"), JSON.stringify({ label, model, tries, summary, results }, null, 1));
console.log(Object.entries(summary).map(([k, v]) => `${k.padEnd(40)} ${v}`).join("\n"));

const base = arg("compare");
if (base) {
  const before = JSON.parse(readFileSync(join(outDir, base + ".json"), "utf8")) as { summary: Record<string, unknown>; results: Result[] };
  console.log(`\ncompared with ${base}:`);
  for (const [k, v] of Object.entries(summary)) console.log(`${k.padEnd(40)} ${before.summary[k]} -> ${v}`);
  for (const r of results) {
    const old = before.results.find(x => x.name === r.name);
    if (!old) continue;
    const bad = (x: Result) => x.replies.filter(y => y.problems.length).length / x.replies.length;
    if (bad(r) > bad(old)) console.log(`worse: ${r.name} (${pct(bad(old), 1)}% -> ${pct(bad(r), 1)}% with problems)`);
  }
}
process.chdir(root);
// Clear her state first: saving on exit would recreate files in the folder being removed.
process.removeAllListeners("exit");
unlinkSync(join(home, "node_modules")); // only the link; throws rather than touching the real folder
rmSync(home, { recursive: true, force: true });
process.exit(0);
