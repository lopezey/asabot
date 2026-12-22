import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseWhen, parseDate } from "../src/when.ts";
import { fromWall, toWall, zoneOf } from "../src/zones.ts";
import { Planner, birthdayWish, nextTime, parseReminder, plainTime, toYou, type Asker, type Reminder } from "../src/planner.ts";

const now = new Date(2026, 11, 22, 15, 10); // a Tuesday, 3:10 in the afternoon
const file = () => join(mkdtempSync(join(tmpdir(), "asa-planner-")), "planner.json");
const asker = (more: Partial<Asker> = {}): Asker => ({ userId: "1", place: { kind: "server", channelId: "c" }, now, time: plainTime, names: new Map([["1", "kev"], ["2", "Juno"]]), ...more });
const when = (s: string, from = now) => { const w = parseWhen(s, from); return w && w !== "past" ? w.at.toString().slice(4, 21) : w; };

test("times are read the way people type them", () => {
  for (const [said, want] of [
    ["at 8", "Dec 22 2026 20:00"], ["at 3", "Dec 23 2026 15:00"], ["at 8am", "Dec 23 2026 08:00"], ["at 20:30", "Dec 22 2026 20:30"], ["at eight thirty", "Dec 22 2026 20:30"], ["at nine p.m.", "Dec 22 2026 21:00"], ["8pm", "Dec 22 2026 20:00"],
    ["in 20 min", "Dec 22 2026 15:30"], ["in an hour and a half", "Dec 22 2026 16:40"], ["in half an hour", "Dec 22 2026 15:40"], ["in 1h30", "Dec 22 2026 16:40"], ["in 2 days", "Dec 24 2026 15:10"],
    ["tomorrow", "Dec 23 2026 10:00"], ["tmrw at 5", "Dec 23 2026 17:00"], ["tomorrow morning", "Dec 23 2026 09:00"], ["tonight", "Dec 22 2026 21:00"], ["tonight at 1", "Dec 23 2026 01:00"],
    ["friday at 9", "Dec 25 2026 09:00"], ["friday night", "Dec 25 2026 21:00"], ["next friday", "Jan 01 2027 10:00"], ["sat at 7", "Dec 26 2026 19:00"], ["march 3 at 6pm", "Mar 03 2027 18:00"], ["at midnight", "Dec 23 2026 00:00"]
  ] as const) assert.equal(when(said), want, said);
  assert.equal(when("at 3", new Date(2026, 11, 22, 23, 0)), "Dec 23 2026 03:00");
  assert.equal(when("today at 2pm"), "past");
  for (const s of ["today", "may i ask", "at 8 people", "sat with him", "at 99"]) assert.equal(when(s), null, s);
  assert.deepEqual([parseDate("3/14"), parseDate("14/3"), parseDate("3rd of march")].map(d => d && [d.month, d.day]), [[3, 14], [3, 14], [3, 3]]);
  assert.equal(parseDate("feb 30"), null);
});

test("a reminder is told apart from other uses of the word", () => {
  const ask = parseReminder("asa remind me at 8 to call my mom", "Asa", now);
  assert.ok(ask && typeof ask === "object");
  assert.equal(ask.what, "call your mom");
  for (const [s, what] of [["yo asa can you remind me to queue at 8?", "queue"], ["asa in 20 min remind me to check the oven pls", "check the oven"], ["remind me tomorrow that i'm on dishes", "you're on dishes"], ["set a reminder for 9pm to log off", "log off"], ["Asa, remind me in 5 minutes.", ""], ["remind us friday at 9 about the raid", "the raid"]] as const) {
    const a = parseReminder(s, "Asa", now);
    assert.ok(a && typeof a === "object" && a.at instanceof Date, s);
    assert.equal(a.what, what, s);
  }
  for (const s of ["you remind me of my ex", "that reminds me", "asa remind me why i play this game", "remind me what his name is", "kev was reminded at 8"]) assert.equal(parseReminder(s, "Asa", now), null, s);
  for (const [s, what] of [["asa ping me in 10 min", ""], ["wake me up at 7am", ""], ["asa tell me to eat at 9", "eat"], ["dm me tomorrow at 5 about the raid", "the raid"]] as const) {
    const a = parseReminder(s, "Asa", now);
    assert.ok(a && typeof a === "object", s);
    assert.equal(a.what, what, s);
  }
  for (const s of ["asa tell me who wins tonight", "ping me", "wake me up inside", "they pinged me at 8"]) assert.equal(parseReminder(s, "Asa", now), null, s);
  assert.equal(parseReminder("asa remind kev at 8 to queue", "Asa", now), "someone");
  for (const s of ["asa remind me every hour to drink water", "remind me every 20 minutes to stand up", "remind me every other day at 8 to shave"]) assert.equal(parseReminder(s, "Asa", now), "repeating", s);
  assert.equal(toYou("take my meds at 8 am, i'm forgetful"), "take your meds at 8 am, you're forgetful");
});

test("a reminder is kept through a restart and comes once", async () => {
  const f = file(), p = new Planner("Asa", f);
  assert.match(p.answer("asa remind me at 8 to queue", asker())!, /8 pm/);
  const again = new Planner("Asa", f), sent: string[] = [], send = async (_: Reminder, text: (who: string) => string) => { sent.push(text("<@1>")); };
  await again.sendDue(send, new Date(2026, 11, 22, 19, 59).getTime());
  assert.equal(sent.length, 0);
  await again.sendDue(send, new Date(2026, 11, 22, 20, 0).getTime());
  await again.sendDue(send, new Date(2026, 11, 22, 20, 1).getTime());
  assert.equal(sent.length, 1);
  assert.match(sent[0]!, /^<@1> .*queue/);
  assert.deepEqual(JSON.parse(readFileSync(f, "utf8")).reminders, []);
});

test("repeating reminders come back at the same hour until they're cancelled", async () => {
  for (const [s, every, at, what] of [
    ["asa remind me every day at 8 to drink water", "day", "Dec 22 2026 20:00", "drink water"], ["remind me to log off every night", "day", "Dec 22 2026 21:00", "log off"],
    ["asa remind me every monday at 9am about the raid", "week", "Dec 28 2026 09:00", "the raid"], ["remind me every weekday at 7am to wake up", "weekday", "Dec 23 2026 07:00", "wake up"], ["remind me monthly on jan 31 at 9am to pay rent", "month", "Jan 31 2027 09:00", "pay rent"]
  ] as const) {
    const a = parseReminder(s, "Asa", now);
    assert.ok(a && typeof a === "object" && a.at instanceof Date, s);
    assert.deepEqual([a.every, a.at.toString().slice(4, 21), a.what], [every, at, what], s);
  }
  const next = (from: Date, every: "day" | "weekday" | "week" | "month", after: Date) => nextTime(from, every, after).toString().slice(4, 21);
  assert.equal(next(new Date(2026, 11, 25, 7), "weekday", new Date(2026, 11, 25, 7, 0, 5)), "Dec 28 2026 07:00");
  assert.equal(next(new Date(2027, 0, 31, 9), "month", new Date(2027, 0, 31, 9, 1)), "Feb 28 2027 09:00");
  const p = new Planner("Asa", file()), sent: number[] = [], send = (at: Date) => p.sendDue(async () => { sent.push(at.getDate()); }, at.getTime());
  assert.match(p.answer("asa remind me every day at 8 to drink water", asker())!, /every day/);
  await send(new Date(2026, 11, 22, 20)); await send(new Date(2026, 11, 22, 20, 1)); await send(new Date(2026, 11, 23, 20));
  await send(new Date(2026, 11, 27, 12)); // off for days: once, not once per missed day
  assert.deepEqual(sent, [22, 23, 27]);
  assert.match(p.answer("asa stop reminding me to drink water", asker())!, /not reminding u to drink water/);
  await send(new Date(2026, 11, 28, 20));
  assert.equal(sent.length, 3);
  const q = new Planner("Asa", file());
  q.answer("asa remind me every day at 8 to eat", asker());
  await q.sendDue(async () => "gone", new Date(2026, 11, 22, 20).getTime());
  assert.match(q.answer("any reminders?", asker())!, /none/);
});

test("one that can't be sent is tried again, and a late one says so", async () => {
  const p = new Planner("Asa", file()), sent: string[] = [];
  p.answer("asa remind me in 5 minutes to stretch", asker());
  await p.sendDue(async () => { throw Error("offline"); }, now.getTime() + 6 * 60_000);
  await p.sendDue(async (_, text) => { sent.push(text("")); }, now.getTime() + 30 * 60_000);
  assert.match(sent[0]!, /offline.*stretch/);
});

test("without a time she asks when, and the next message answers", () => {
  const p = new Planner("Asa", file());
  assert.match(p.answer("asa remind me to drink water", asker())!, /when|time/);
  assert.equal(p.answer("lol ok", asker()), null);
  assert.equal(p.answersWhen("8", "1", "c", now), true);
  for (const [s, who, where] of [["lol", "1", "c"], ["8", "2", "c"], ["8", "1", "other"]] as const) assert.equal(p.answersWhen(s, who, where, now), false);
  assert.equal(p.answer("8", asker({ userId: "2" })), null);
  assert.match(p.answer("8", asker())!, /8 pm/);
  assert.match(p.answer("what are my reminders", asker())!, /8 pm: drink water/);
});

test("reminders from a DM are never mentioned in the server", () => {
  const p = new Planner("Asa", file());
  p.answer("remind me at 8 to buy kev's present", asker({ place: { kind: "dm" } }));
  assert.doesNotMatch(p.answer("what are my reminders", asker())!, /present/);
  assert.match(p.answer("what are my reminders", asker({ place: { kind: "dm" } }))!, /present/);
  assert.doesNotMatch(p.answer("cancel all my reminders", asker())!, /gone/);
});

test("reminders can be cancelled by what they're about", () => {
  const p = new Planner("Asa", file());
  p.answer("remind me at 8 to queue", asker()); p.answer("remind me at 9 to eat", asker());
  assert.match(p.answer("cancel my reminder", asker())!, /^which one\n/);
  assert.match(p.answer("cancel the queue reminder", asker())!, /queue/);
  assert.doesNotMatch(p.answer("show my reminders", asker())!, /queue/);
  p.answer("cancel all my reminders", asker());
  assert.match(p.answer("any reminders?", asker())!, /none/);
});

test("birthdays: said in the server, posted once that day, never from a DM", () => {
  const p = new Planner("Asa", file());
  assert.match(p.answer("asa my birthday is march 3", asker())!, /march 3/);
  assert.match(p.answer("my bday is 5/9", asker({ userId: "2", place: { kind: "dm" } }))!, /stays in here/);
  assert.match(p.answer("when's juno's birthday", asker())!, /never told me/);
  assert.equal(p.answer("when is my bday", asker()), "march 3");
  assert.equal(p.answer("whose birthday is next", asker()), "kev: march 3");
  for (const s of ["my birthday was so mid", "my birthday is on a friday this year", "is my birthday march 3?", "happy birthday kev", "when's jesus' birthday"]) assert.equal(p.answer(s, asker()), null, s);
  const day = new Date(2027, 2, 3, 10, 5);
  assert.deepEqual(p.birthdaysDue(new Date(2027, 2, 3, 8)), []);
  assert.deepEqual(p.birthdaysDue(day), [{ userId: "1", channelId: "c" }]);
  p.birthdayPosted("1", day);
  assert.deepEqual(p.birthdaysDue(day), []);
  assert.equal(p.birthdaysDue(new Date(2028, 2, 3, 12)).length, 1);
  p.setBirthday("2", 2, 29, "c");
  assert.equal(p.birthdaysDue(new Date(2027, 1, 28, 12)).length, 1);
  assert.equal(p.birthdaysDue(new Date(2028, 1, 28, 12)).length, 0);
  assert.match(p.answer("forget my birthday", asker())!, /forgot/);
  assert.match(birthdayWish("1", 0), /<@1>/);
});

test("said on the day itself, she doesn't congratulate them twice", () => {
  const p = new Planner("Asa", file());
  assert.match(p.answer("asa my birthday is today", asker())!, /happy birthday/);
  assert.deepEqual(p.birthdaysDue(now), []);
});

test("a damaged file is set aside, not wiped", () => {
  const f = file();
  writeFileSync(f, "{oops");
  assert.equal(new Planner("Asa", f).answer("any reminders?", asker())!.length > 3, true);
  assert.equal(readFileSync(f + ".damaged", "utf8"), "{oops");
});

test("time zones are read the way people say them", () => {
  for (const [s, z] of [["pst", "America/Los_Angeles"], ["Pacific Time", "America/Los_Angeles"], ["eastern", "America/New_York"], ["london", "Europe/London"], ["Europe/Madrid", "Europe/Madrid"], ["tokyo", "Asia/Tokyo"]] as const) assert.equal(zoneOf(s), z, s);
  for (const s of ["bed", "break", "", "trouble"]) assert.equal(zoneOf(s), null, s);
  // Around the day the clocks change, too.
  for (const at of [new Date("2026-12-22T21:10:00Z"), new Date("2027-03-14T09:30:00Z"), new Date("2027-03-14T10:30:00Z"), new Date("2026-11-01T12:00:00Z")]) for (const z of ["America/Los_Angeles", "Asia/Kolkata", "Europe/London"])
    assert.equal(fromWall(toWall(at, z), z).toISOString(), at.toISOString());
});

test("reminders go by the asker's own clock once she knows it", async () => {
  const at = new Date("2026-12-22T21:10:00Z"); // 1:10 pm pacific, 4:10 pm eastern
  const p = new Planner("Asa", file()), saved = () => JSON.parse(readFileSync(p.file, "utf8")).reminders.map((r: Reminder) => new Date(r.at).toISOString());
  p.answer("asa remind me at 8pm est to queue", asker({ now: at }));
  assert.deepEqual(saved(), ["2026-12-23T01:00:00.000Z"]);
  p.answer("cancel all my reminders", asker({ now: at }));
  assert.match(p.answer("asa my time zone is pacific btw", asker({ now: at }))!, /ok, pacific time/);
  assert.match(p.answer("asa remind me at 8 to queue", asker({ now: at }))!, /8 pm/);
  assert.deepEqual(saved(), ["2026-12-23T04:00:00.000Z"]);
  // Someone else still goes by the server's.
  assert.equal(p.answer("what's my time zone", asker({ now: at, userId: "2" }))!.includes("server"), true);
  // "every day at 8" stays 8 when the clocks change there.
  const q = new Planner("Asa", file()), march = new Date("2027-03-13T20:00:00Z");
  q.answer("im in pacific time", asker({ now: march })); q.answer("remind me every day at 8pm to eat", asker({ now: march }));
  await q.sendDue(async () => {}, new Date("2027-03-14T04:00:00Z").getTime());
  assert.equal(new Date(JSON.parse(readFileSync(q.file, "utf8")).reminders[0].at).toISOString(), "2027-03-15T03:00:00.000Z");
});

test("telling her the zone fixes the reminder she just got wrong, not one counted from now", () => {
  const p = new Planner("Asa", file()), at = (h: number) => new Date(2026, 11, 22, h, 10);
  p.answer("asa remind me in 20 min to stretch", asker({ now: at(9) })); p.answer("asa remind me tomorrow at 8pm to queue", asker({ now: at(9) }));
  const before = JSON.parse(readFileSync(p.file, "utf8")).reminders as Reminder[];
  assert.match(p.answer("asa im in tokyo time", asker({ now: at(9) }))!, /that reminder is/);
  const after = JSON.parse(readFileSync(p.file, "utf8")).reminders as Reminder[];
  assert.equal(after[0]!.at, before[0]!.at);
  assert.equal(toWall(new Date(after[1]!.at), "Asia/Tokyo").getHours(), 20);
  for (const s of ["im in the shower", "im on my way", "im in bed", "its time to go"]) assert.equal(p.answer(s, asker()), null, s);
});
