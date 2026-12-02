/**
 * Roam ships Blueprint 3 with 125 exports and some common names are missing (`Kbd`,
 * `SegmentedControl`, `Section`). Rendering a missing component crashes the whole Roam
 * app (seen in Roam), so every Blueprint import in src must exist in Roam's export list.
 * Synced from roam-plugin-lab/shared — edit there, then run `npm run sync-core`.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import exports from "./roam-blueprint-exports.json";

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sources(path) : /\.tsx?$/.test(name) && !name.endsWith(".d.ts") ? [path] : [];
  });
}

describe("Blueprint imports (seen in Roam)", () => {
  it("only uses components that Roam's Blueprint actually exports", () => {
    const root = join(import.meta.dirname, "../../src");
    const used = new Set<string>();
    for (const file of sources(root)) {
      const text = readFileSync(file, "utf8");
      for (const match of text.matchAll(/import\s*\{([^}]+)\}\s*from\s*"@blueprintjs\/core"/g)) {
        for (const name of match[1].split(",")) {
          const clean = name.replace(/\btype\b/, "").split(" as ")[0].trim();
          if (clean) used.add(clean);
        }
      }
    }
    const missing = [...used].filter((name) => !exports.includes(name));
    expect(missing).toEqual([]);
  });
});
