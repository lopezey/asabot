/**
 * Real messages through her real Telegram code (src/index.ts) in a throwaway copy, with a fake Telegram
 * and a fake Discord. Nothing leaves this computer except her usual lookups. Needs Ollama.
 *
 *   npm run telegram-test
 */
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { setTimeout as wait } from "node:timers/promises";
import { ChannelType, Client, Collection, Events } from "discord.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), ".."), home = mkdtempSync(join(tmpdir(), "asa-telegram-test-"));
cpSync(join(root, "src"), join(home, "src"), { recursive: true });
cpSync(join(root, "package.json"), join(home, "package.json"));
mkdirSync(join(home, "data"));
symlinkSync(join(root, "node_modules"), join(home, "node_modules"), "junction");
const GUILD = "900000000000000001", ASA = "900000000000000002", KEV = "910000000000000001", JUNO = "910000000000000002", CHAT = "920000000000000001", NEWS = "920000000000000002";
Object.assign(process.env, {
  DISCORD_TOKEN: "telegram-test-" + process.pid, DISCORD_GUILD_ID: GUILD, MESSAGE_CONTENT_INTENT: "true", VOICE_BACKEND: "local",
  CHIME_RATE: "0", REACTION_RATE: "0", TELEGRAM_BOT_TOKEN: "fake", TELEGRAM_LINKS: "123456789:910000000000000001", WRAPPED_CHANNEL_ID: "", UNRAID_URL: "", UNRAID_API_KEY: "", CHAT_TIMEOUT_MS: "120000"
});

/** What's sent, what has to be in the answer, and what can't be. */
const TALK: [string, RegExp?, RegExp?][] = [
  ["split 87.50 between 4 of us with 20% tip", /26\.25/],
  ["a bat and ball cost 1.10 total and the bat costs 1 dollar more than the ball how much is the ball", /5 cents|five cents|0?\.05|5\s?¢/i],
  ["how do i find diamonds in minecraft", /-5\d|-6\d/],
  ["how do i counter haze in deadlock"],
  ["movie at 8 or 10? dizzy works til 9", /\b10\b/],
  ["i used to be a banker but i lost interest"],
  ["i put way too much salt in my soup", /water|broth|potato|lemon|vinegar|stock|dilut|cream|sugar|acid/i],
  ["what year did minecraft come out", /2009|2011/],
  ["how are u today", undefined, /^#|SAY:/],
  ["i have the high ground", undefined, /star wars/i]
];
// Everything she sent for each question: a longer answer comes in two messages.
const answers: string[][] = TALK.map(() => []);
let asked = 0, lastSent = 0;
const finished = () => !asked || (answers[asked - 1]!.length > 0 && Date.now() - lastSent > 5000);
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  if (!url.includes("api.telegram.org")) return realFetch(input, init);
  const answer = (result: unknown) => new Response(JSON.stringify({ ok: true, result }), { headers: { "Content-Type": "application/json" } });
  if (url.endsWith("/sendMessage")) { answers[asked - 1]!.push((JSON.parse(String(init?.body)) as { text: string }).text); lastSent = Date.now(); }
  if (!url.includes("/getUpdates")) return answer(url.endsWith("/getMe") ? { id: 1, username: "asa" } : true);
  // The next one goes out once she has answered the last.
  if (asked >= TALK.length || !finished()) { await wait(200); return answer([]); }
  const text = TALK[asked++]![0];
  return answer([{ update_id: asked, message: { message_id: asked, date: Math.floor(Date.now() / 1000), from: { id: 123456789 }, chat: { id: 123456789, type: "private" }, text } }]);
}) as typeof fetch;

interface Sent { where: string; content: string; pings: string[] }
const sent: Sent[] = [];
const note = (where: string) => async (p: { content: string; allowedMentions?: { users?: string[]; parse?: string[] } }) => {
  if (p.allowedMentions?.parse?.length || !p.allowedMentions) throw Error("a post that could ping everyone: " + p.content);
  sent.push({ where, content: p.content, pings: p.allowedMentions.users || [] });
};
const user = (id: string, name: string) => ({ id, bot: id === ASA, username: name, globalName: name, send: async () => {}, createDM: async () => ({ id: "dm" + id, messages: { fetch: async () => new Collection() } }) });
const users = new Map([[ASA, user(ASA, "Asa")], [KEV, user(KEV, "kev")], [JUNO, user(JUNO, "juno")]]);
const member = (id: string) => ({ id, displayName: users.get(id)!.username, user: users.get(id)! });
const channel = (id: string) => ({ id, name: id, type: ChannelType.GuildText, isTextBased: () => true, send: note(id), permissionsFor: () => null });
const channels = new Map([[CHAT, channel(CHAT)], [NEWS, channel(NEWS)]]);
let registered: { name: string }[] = [];
let client!: Client;
const guild = {
  id: GUILD, name: "test", ownerId: "1", get client() { return client; }, commands: { set: async (c: { name: string }[]) => { registered = c; } },
  members: { me: member(ASA), cache: new Collection([...users.keys()].map(id => [id, member(id)])), fetch: async (id: string) => users.has(id) ? member(id) : Promise.reject(Error("Unknown Member")) },
  channels: { cache: new Collection(), fetch: async (id: string) => channels.get(id) ?? Promise.reject(Error("Unknown Channel")) }, emojis: { cache: new Collection() }, roles: { everyone: {} }
};
Client.prototype.login = async function (this: Client) {
  client = this;
  (this as unknown as { user: unknown }).user = { id: ASA, bot: true, username: "Asa", tag: "Asa#0" };
  (this.guilds.cache as unknown as Map<string, unknown>).set(GUILD, guild);
  (this.users as unknown as { fetch: unknown }).fetch = async (id: string) => users.get(id);
  return "planner-test";
};
await import(pathToFileURL(join(home, "src", "index.ts")).href);
client.emit(Events.ClientReady, client as never);

for (let i = 0; i < 2400 && !(asked === TALK.length && finished()); i++) await wait(100);
let failed = 0;
TALK.forEach(([said, must, never], i) => {
  const parts = answers[i]!, a = parts.join("\n"), ok = a && new Set(parts).size === parts.length && (!must || must.test(a)) && !(never?.test(a)) && !/SAY:|^#|\[\[/m.test(a);
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${said}  ->  ${a.replace(/\n/g, " / ") || "(nothing)"}`);
});
console.log(failed ? `\n${failed} failed` : "\nall good");
process.exit(failed ? 1 : 0);
