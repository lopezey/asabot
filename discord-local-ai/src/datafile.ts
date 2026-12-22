/** Small JSON files in data/. Written to a second file first, so a crash never leaves half of one. */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const dataDir = resolve(dirname(fileURLToPath(import.meta.url)), "..", "data");

export function loadJson<T extends object>(file: string, empty: T): T {
  try {
    if (existsSync(file)) return { ...empty, ...(JSON.parse(readFileSync(file, "utf8")) as Partial<T>) };
  } catch (err) {
    // Kept, so nobody's reminders are lost for good because of one bad character.
    console.warn(`${file} is damaged, starting a new one:`, (err as Error).message);
    try { renameSync(file, file + ".damaged"); } catch { /* nothing to keep */ }
  }
  return empty;
}

export function saveJson(file: string, value: object): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file + ".tmp", JSON.stringify(value, null, 1));
  renameSync(file + ".tmp", file);
}

export const inData = (name: string) => join(dataDir, name);
