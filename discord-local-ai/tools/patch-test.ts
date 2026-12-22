/**
 * Asks her about real patches, with today's notes, and shows her answers under the part she was
 * given, so what she says can be checked against it. Needs Ollama and the internet.
 *
 *   npm run patch-test
 */
import { chatReply, chatTimeoutMs, warmModel } from "../src/local.ts";
import { cleanChatReply } from "../src/policy.ts";
import { relevantPart } from "../src/patches.ts";
import { notesFor, telegramAnswer, telegramSystem, type Turn } from "../src/surfaces.ts";

const asked: [string, string?][] = [
  ["asa what changed in the new deadlock patch"], ["asa what do you think about the new patch", "deadlock dropped a patch today"],
  ["what got nerfed in the new valorant patch"], ["asa did vayne get buffed in league"], ["whats in the latest marvel rivals update"],
  ["asa did they nerf haze in deadlock"], ["any new overwatch patch"], ["whats new in the tf2 update"], ["thoughts on the new helldivers patch"], ["what changed in the latest minecraft update"], ["whats new in the fortnite update"]
];
await warmModel();
for (const [said, before] of asked) {
  const chat = before ? [before] : [], notes = await notesFor(said, "Asa", chat);
  console.log(`\n## ${said}${before ? `   (after "${before}")` : ""}`);
  if (notes) console.log(`   ${notes.title} (${notes.date}): ${relevantPart(notes, said).text.replace(/\n/g, " / ")}`);
  const recent: string[] = [];
  for (let i = 0; i < 3; i++) {
    const turn: Turn = { name: "Asa", speaker: "kev", said, recent, opinions: [], chat, notes };
    const out = await telegramAnswer(turn, telegramSystem(turn), async (system, heat) =>
      cleanChatReply(await chatReply([{ role: "system", content: system }, { role: "user", content: JSON.stringify({ speaker: "kev", said }) }], AbortSignal.timeout(chatTimeoutMs), false, heat)));
    recent.push(out);
    console.log("- " + out);
  }
}
