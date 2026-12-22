import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PatchAlerts } from "../src/patchalerts.ts";
import type { PatchNotes } from "../src/patches.ts";

const file = () => join(mkdtempSync(join(tmpdir(), "asa-patches-")), "patch-alerts.json");
const patch = (title: string, date: string, more: Partial<PatchNotes> = {}): PatchNotes => ({ game: "Deadlock", title, date, text: "x".repeat(500), url: "https://x/" + title, ...more });

test("patch alerts say nothing until a game is added and a channel picked", async () => {
  let now = patch("a", "2026-12-01");
  const f = file(), alerts = new PatchAlerts(f, async () => now), posted: string[] = [], post = async (n: PatchNotes) => { posted.push(n.title); };
  assert.equal(alerts.active, false);
  assert.match(await alerts.add("deadlock"), /added \*\*Deadlock\*\*.*\n.*off/);
  now = patch("b", "2026-12-02");
  await alerts.check(post);
  assert.deepEqual(posted, []);
  alerts.turnOn("c");
  await alerts.check(post); await alerts.check(post);
  assert.deepEqual(posted, ["b"]);
  now = patch("c", "2026-12-03");
  await new PatchAlerts(f, async () => now).check(post);
  assert.deepEqual(posted, ["b", "c"]);
  const last = new PatchAlerts(f, async () => patch("d", "2026-12-04"));
  assert.match(last.turnOff(), /off/);
  await last.check(post);
  assert.equal(posted.length, 2);
});

test("the current patch, tiny hotfixes and old posts don't count as news", async () => {
  let now = patch("a", "2026-12-05");
  const alerts = new PatchAlerts(file(), async () => now), posted: string[] = [], post = async (n: PatchNotes) => { posted.push(n.title); };
  alerts.turnOn("c"); await alerts.add("deadlock");
  await alerts.check(post);
  now = patch("old", "2026-11-01"); await alerts.check(post);
  now = patch("hotfix", "2026-12-06", { tiny: true }); await alerts.check(post);
  assert.deepEqual(posted, []);
  now = patch("big", "2026-12-07"); await alerts.check(post);
  assert.deepEqual(posted, ["big"]);
});

test("a post that failed is tried again; an unknown game isn't added", async () => {
  let now: PatchNotes | null = patch("a", "2026-12-05");
  const alerts = new PatchAlerts(file(), async () => now), posted: string[] = [];
  alerts.turnOn("c"); await alerts.add("deadlock");
  now = patch("b", "2026-12-06");
  await alerts.check(async () => { throw Error("discord is down"); });
  await alerts.check(async n => { posted.push(n.title); });
  assert.deepEqual(posted, ["b"]);
  now = null;
  assert.match(await alerts.add("minecraft"), /couldn't find/);
  assert.match(alerts.remove("dead"), /removed/);
  assert.match(alerts.status(), /none/);
});
