/**
 * Says something when a game the group plays gets a new patch. Nothing is posted until someone who
 * manages the server has added a game and picked a channel.
 */
import { inData, loadJson, saveJson } from "./datafile.ts";
import { latestPatch, type PatchNotes } from "./patches.ts";

interface Saved { on: boolean; channelId?: string; games: Record<string, { name: string; seen: string }> }
const keyOf = (game: string) => game.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const idOf = (n: PatchNotes) => n.date + "|" + (n.url || n.title);

export class PatchAlerts {
  private saved: Saved;
  private checking = false;
  readonly file: string;
  private readonly look: (game: string) => Promise<PatchNotes | null>;
  constructor(file = inData("patch-alerts.json"), look: (game: string) => Promise<PatchNotes | null> = g => latestPatch(g)) {
    this.file = file;
    this.look = look;
    this.saved = loadJson<Saved>(file, { on: false, games: {} });
  }
  private save() { saveJson(this.file, this.saved); }
  get active() { return this.saved.on && !!this.saved.channelId && Object.keys(this.saved.games).length > 0; }
  get channelId() { return this.saved.channelId; }

  /** The patch that's out now counts as seen: only the next one gets a post. */
  async add(game: string): Promise<string> {
    if (Object.keys(this.saved.games).length >= 15) return "that's 15 games already, remove one first";
    const notes = await this.look(game).catch(() => undefined);
    if (notes === undefined) return "couldn't reach the patch notes just now, try again in a bit";
    if (!notes) return `couldn't find patch notes for "${game}". it works for games on Steam, plus Minecraft, Valorant, League and Overwatch. use the full name`;
    const had = !!this.saved.games[keyOf(notes.game)];
    this.saved.games[keyOf(notes.game)] = { name: notes.game, seen: idOf(notes) };
    this.save();
    return `${had ? "already had" : "added"} **${notes.game}**. latest patch: ${notes.title} (${notes.date})` + (this.active ? "" : "\nalerts are off: use `/patches action:Turn on here` in the channel you want them in");
  }
  remove(game: string): string {
    const k = keyOf(game), hit = Object.keys(this.saved.games).find(g => g === k) || Object.keys(this.saved.games).find(g => k && g.includes(k));
    if (!hit) return "that one isn't on the list";
    const { name } = this.saved.games[hit]!;
    delete this.saved.games[hit];
    this.save();
    return `removed **${name}**`;
  }
  turnOn(channelId: string): string {
    this.saved.on = true; this.saved.channelId = channelId; this.save();
    return `patch alerts go in <#${channelId}>` + (this.active ? "" : ". no games yet: add one with `/patches action:Add a game`");
  }
  turnOff(): string { this.saved.on = false; this.save(); return "patch alerts are off"; }
  status(): string {
    const games = Object.values(this.saved.games).map(g => g.name).join(", ") || "none";
    return `patch alerts: ${this.saved.on && this.saved.channelId ? `on, in <#${this.saved.channelId}>` : "off"}\ngames: ${games}`;
  }

  /** Looks at every game and posts what's new. A patch that couldn't be posted is tried again next time. */
  async check(post: (notes: PatchNotes) => Promise<void>): Promise<void> {
    if (!this.active || this.checking) return;
    this.checking = true;
    try {
      for (const [key, game] of Object.entries(this.saved.games)) {
        try {
          const notes = await this.look(game.name), known = game.seen.split("|")[0]!;
          // An older one turning up again (a deleted post) isn't news.
          if (!notes || idOf(notes) === game.seen || (notes.date && known && notes.date < known)) continue;
          if (!notes.tiny && this.active) await post(notes);
          if (this.saved.games[key]) { this.saved.games[key]!.seen = idOf(notes); this.save(); }
        } catch (err) {
          console.warn(`Patch check for ${game.name} failed:`, (err as Error).message);
        }
      }
    } finally { this.checking = false; }
  }
}
