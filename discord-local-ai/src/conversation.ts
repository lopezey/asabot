/**
 * The channel as it really happened: everyone's lines and Asa's own, in order, read from Discord
 * each time. That keeps "he", "that" and "the other one" meaningful, and survives restarts because
 * Discord holds the history, not this process.
 */
import type { Message } from "./local.ts";

export interface ChatLine {
  id: string;
  authorId: string;
  ts: number;
  speaker: string;
  text: string;
  own: boolean;
  /** What a picture in this message shows, when it was described or drawn. */
  picture?: string;
  hasPicture?: boolean;
  replyTo?: { speaker: string; said: string };
}

const HOUR = 3_600_000;

/**
 * The lines that belong to the current conversation, oldest first: the last `max`, up to `windowMs`
 * old, and nothing from before a silence longer than `gapMs` (that was another conversation).
 */
export function currentConversation(lines: ChatLine[], now: number, opts: { max?: number; gapMs?: number; windowMs?: number } = {}): ChatLine[] {
  const { max = 24, gapMs = 3 * HOUR, windowMs = 12 * HOUR } = opts;
  const sorted = lines.filter(l => l.text.trim() || l.picture || l.hasPicture).sort((a, b) => b.ts - a.ts);
  const kept: ChatLine[] = [];
  let newer = now;
  for (const l of sorted) {
    if (kept.length >= max || now - l.ts > windowMs || newer - l.ts > gapMs) break;
    kept.unshift(l);
    newer = l.ts;
  }
  return kept;
}

/** One chat message per line: hers as the assistant, everyone else's as {speaker, said}. */
export function toTurns(lines: ChatLine[]): Message[] {
  const turns: Message[] = [];
  for (const [i, l] of lines.entries()) {
    const text = l.text.replace(/\s+/g, " ").trim().slice(0, 300);
    if (l.own) {
      const said = l.picture ? `[sent a picture: ${l.picture}]` : text || "[sent a picture]";
      const last = turns[turns.length - 1];
      // Her bursts were one reply.
      if (last?.role === "assistant") last.content += "\n" + said;
      else turns.push({ role: "assistant", content: said });
      continue;
    }
    // Who they replied to only matters when it isn't simply the line before.
    const before = lines[i - 1];
    const replyTo = l.replyTo && !(before && before.speaker === l.replyTo.speaker) ? { speaker: l.replyTo.speaker, said: l.replyTo.said.slice(0, 120) } : undefined;
    turns.push({
      role: "user",
      content: JSON.stringify({
        speaker: l.speaker,
        said: text || "[sent a picture]",
        ...(replyTo ? { replyingTo: replyTo } : {}),
        ...(l.picture ? { picture_they_shared: l.picture.slice(0, 200) } : {})
      })
    });
  }
  return turns;
}

/** How she should read it. Only added when there is a conversation to follow. */
export const CONVERSATION_NOTE =
  "\nThe messages below are the channel's chat in order, and yours are in it too. People also talk to each other, not only to you. Use it to know what words like 'he', 'it' or 'that' mean and who said what. " +
  "Answer only the last message, so that your line makes literal sense right after it. Stay consistent with what you said earlier, and never repeat anyone's lines.";

// Measured on her real prompts: about 4.3 characters a token. Lower, so emoji and slang still fit.
const CHARS_PER_TOKEN = 3.7;
export const estimateTokens = (text: string) => Math.ceil(text.length / CHARS_PER_TOKEN);

/**
 * Drops the oldest turns until the prompt fits. Ollama would otherwise cut it silently. The newest
 * `keep` turns always stay.
 */
export function fitTurns(turns: Message[], system: string, live: string, budget: number, keep = 4): Message[] {
  let room = budget - estimateTokens(system) - estimateTokens(live);
  const out: Message[] = [];
  for (let i = turns.length - 1; i >= 0; i--) {
    const cost = estimateTokens(turns[i]!.content) + 6; // role markers
    if (out.length >= keep && cost > room) break;
    out.unshift(turns[i]!);
    room -= cost;
  }
  return out;
}
