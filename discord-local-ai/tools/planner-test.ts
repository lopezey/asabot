/**
 * Reminders, birthdays and patch alerts from start to finish, in a throwaway copy with a fake
 * Discord: the slash commands, posting on time, and who gets pinged. The patch post is a real
 * patch from the internet with her real take on it (needs Ollama; without it the post has no take).
 * About a minute.
 *
 *   npm run planner-test
 */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { setTimeout as wait } from "node:timers/promises";
import { ChannelType, Client, Collection, Events } from "discord.js";

// Birthdays go out from 10 in the morning, so the test runs in a time zone where it's noon.
const west = new Date().getUTCHours() - 12;
process.env.TZ = `Etc/GMT${west < 0 ? "" : "+"}${west}`;
const now = new Date();
if (now.getHours() !== 12) throw Error("The time zone didn't take.");

const root = resolve(dirname(fileURLToPath(import.meta.url)), ".."), home = mkdtempSync(join(tmpdir(), "asa-planner-test-"));
cpSync(join(root, "src"), join(home, "src"), { recursive: true });
cpSync(join(root, "package.json"), join(home, "package.json"));
mkdirSync(join(home, "data"));
symlinkSync(join(root, "node_modules"), join(home, "node_modules"), "junction");
const data = (f: string) => join(home, "data", f);

const GUILD = "900000000000000001", ASA = "900000000000000002", KEV = "910000000000000001", JUNO = "910000000000000002", GONE = "910000000000000003";
const CHAT = "920000000000000001", NEWS = "920000000000000002", DELETED = "920000000000000009";
// As if she'd been off: one reminder is an hour late, one's channel is gone, and it's Juno's birthday.
const old = Date.now() - 3_600_000;
writeFileSync(data("planner.json"), JSON.stringify({
  nextId: 9,
  reminders: [{ id: 1, userId: JUNO, place: { kind: "server", channelId: CHAT }, at: old, made: old, what: "feed the cat", lead: "to" },
    { id: 2, userId: KEV, place: { kind: "server", channelId: DELETED }, at: old, made: old, what: "the raid", lead: "that" }],
  birthdays: { [JUNO]: { month: now.getMonth() + 1, day: now.getDate(), channelId: CHAT }, [GONE]: { month: now.getMonth() + 1, day: now.getDate(), channelId: CHAT } }
}));
writeFileSync(data("patch-alerts.json"), JSON.stringify({ on: true, channelId: NEWS, games: { deadlock: { name: "Deadlock", seen: "2020-01-01|old" } } }));
Object.assign(process.env, {
  DISCORD_TOKEN: "planner-test-" + process.pid, DISCORD_GUILD_ID: GUILD, MESSAGE_CONTENT_INTENT: "true", VOICE_BACKEND: "local",
  CHIME_RATE: "0", REACTION_RATE: "0", TELEGRAM_BOT_TOKEN: "fake", TELEGRAM_LINKS: "123456789:910000000000000001", WRAPPED_CHANNEL_ID: "", UNRAID_URL: "", UNRAID_API_KEY: "", CHAT_TIMEOUT_MS: "120000"
});

// A fake Telegram: one message comes in, and what she sends is written down. Nothing leaves this computer.
const phone: string[] = [];
let texted = false;
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  if (!url.includes("api.telegram.org")) return realFetch(input, init);
  const answer = (result: unknown) => new Response(JSON.stringify({ ok: true, result }), { headers: { "Content-Type": "application/json" } });
  if (url.endsWith("/sendMessage")) phone.push((JSON.parse(String(init?.body)) as { text: string }).text);
  if (!url.includes("/getUpdates")) return answer(url.endsWith("/getMe") ? { id: 1, username: "asa" } : true);
  if (texted) { await wait(500); return answer([]); }
  texted = true;
  return answer([{ update_id: 1, message: { message_id: 1, date: 1, from: { id: 123456789 }, chat: { id: 123456789, type: "private" }, text: "remind me in 2 seconds to take the trash out" } }]);
}) as typeof fetch;

interface Sent { where: string; content: string; pings: string[] }
const sent: Sent[] = [];
const note = (where: string) => async (p: { content: string; allowedMentions?: { users?: string[]; parse?: string[] } }) => {
  if (p.allowedMentions?.parse?.length || !p.allowedMentions) throw Error("a post that could ping everyone: " + p.content);
  sent.push({ where, content: p.content, pings: p.allowedMentions.users || [] });
};
const user = (id: string, name: string) => ({ id, bot: id === ASA, username: name, globalName: name, send: note("dm:" + id), createDM: async () => ({ id: "dm" + id, messages: { fetch: async () => new Collection() } }) });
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

let failed = 0;
const check = (what: string, ok: unknown, saw = "") => { if (!ok) failed++; console.log(`${ok ? "ok  " : "FAIL"} ${what}${saw ? "  ->  " + saw.replace(/\n/g, " / ") : ""}`); };
async function command(name: string, from: string, manager: boolean, options: Record<string, string | number>): Promise<string> {
  let answer = "";
  const say = async (p: string | { content: string }) => { answer = typeof p === "string" ? p : p.content; };
  client.emit(Events.InteractionCreate, {
    isButton: () => false, isChatInputCommand: () => true, inGuild: () => true, commandName: name, guildId: GUILD, guild, channelId: CHAT, user: users.get(from), deferred: false, replied: false,
    memberPermissions: { has: () => manager }, options: { getString: (k: string) => options[k] ?? null, getInteger: (k: string) => options[k] ?? null },
    reply: say, editReply: say, followUp: say, deferReply: async () => {}
  } as never);
  for (let i = 0; i < 200 && !answer; i++) await wait(100);
  return answer;
}
const until = async (ok: () => unknown, seconds: number) => { for (let i = 0; i < seconds * 10 && !ok(); i++) await wait(100); };

await until(() => sent.length >= 3, 5);
check("commands are registered", ["birthday", "patches"].every(n => registered.some(c => c.name === n)));
const late = sent.find(s => /cat/.test(s.content)), moved = sent.find(s => /raid/.test(s.content)), wish = sent.filter(s => /birthday/i.test(s.content));
check("a reminder missed while off comes late, pinging only them", late?.where === CHAT && /offline/.test(late.content) && late.pings.join() === JUNO, late?.content);
check("its channel is gone: it comes by DM", moved?.where === "dm:" + KEV, moved?.content);
check("one birthday post, and none for someone who left", wish.length === 1 && wish[0]!.pings.join() === JUNO && wish[0]!.where === CHAT, wish[0]?.content);

let a = await command("birthday", KEV, false, { action: "set", month: 2, day: 30 });
check("a day that doesn't exist", /doesn't exist/.test(a), a);
a = await command("birthday", KEV, false, { action: "set", month: 3, day: 14 });
check("set a birthday", /march 14/.test(a), a);
a = await command("birthday", KEV, false, { action: "channel" });
check("only managers pick the channel", /only people/.test(a), a);
a = await command("birthday", KEV, false, { action: "list" });
check("the list has only people still here", /kev: march 14/.test(a) && a.split("\n").length === 2, a);
a = await command("patches", KEV, false, { action: "off" });
check("only managers touch patch alerts", /only people/.test(a), a);
a = await command("patches", KEV, true, { action: "add", game: "fortnite" });
check("a game without notes she can read", /couldn't find/.test(a), a);
a = await command("patches", KEV, true, { action: "add", game: "rivals" });
check("add a game by nickname", /Marvel Rivals/.test(a), a);
a = await command("patches", KEV, true, { action: "list" });
check("the list", /on, in/.test(a) && /Deadlock, Marvel Rivals/.test(a), a);

// A message to her, straight through to the ping. The clock ticks every 15 seconds.
const before = sent.length;
const text = "asa remind me in 3 seconds to call my mom";
client.emit(Events.MessageCreate, {
  id: "1000000000000000001", guildId: GUILD, guild, channelId: CHAT, webhookId: null, system: false, partial: false, attachments: new Collection(), reactions: { cache: new Collection() },
  createdTimestamp: Date.now(), createdAt: new Date(), content: text, author: users.get(KEV), member: member(KEV), reference: null,
  mentions: { users: new Collection(), repliedUser: null, has: () => false }, inGuild: () => true, react: async () => {},
  channel: { ...channels.get(CHAT)!, sendTyping: async () => {}, messages: { fetch: async () => new Collection() } }
} as never);
await until(() => sent.slice(before).some(s => /mom/.test(s.content)), 30);
const said = sent.slice(before).filter(s => s.where === CHAT);
check("she confirms with a time everyone sees in their own zone", /<t:\d+:t>/.test(said[0]?.content || ""), said[0]?.content);
check("then pings them once", said.length === 2 && /<@910000000000000001>.*call your mom/.test(said[1]!.content) && said[1]!.pings.join() === KEV, said[1]?.content);

await until(() => phone.length >= 2, 20);
check("asked on Telegram, it comes back on Telegram", phone.length === 2 && /trash/.test(phone[1]!) && !phone.join().includes("<") && !sent.some(s => /trash out/.test(s.content)), phone.join(" | "));

await until(() => sent.some(s => s.where === NEWS), 120);
const patch = sent.filter(s => s.where === NEWS);
check("one patch post, in the chosen channel, with a link", patch.length === 1 && /https:\/\//.test(patch[0]!.content) && !patch[0]!.pings.length, patch[0]?.content);
await wait(300);
const saved = JSON.parse(readFileSync(data("planner.json"), "utf8")), seen = JSON.parse(readFileSync(data("patch-alerts.json"), "utf8"));
check("nothing is sent twice after a restart", !saved.reminders.length && saved.birthdays[JUNO].posted === now.getFullYear() && !/2020/.test(seen.games.deadlock.seen));
console.log(failed ? `\n${failed} failed` : "\nall good");
process.exit(failed ? 1 : 0);
