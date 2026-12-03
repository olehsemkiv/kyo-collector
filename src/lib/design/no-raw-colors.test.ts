import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(process.cwd(), "src");

/** Файли й теки, переведені на токени (7d). Список росте з кожним під-етапом; у 7f — весь `src/`. */
const MIGRATED = [
  "app/(app)/add",
  "app/(app)/cards",
  "app/(app)/catalog",
  "app/(app)/u/[username]/collection",
  "components/collection",
  "components/templates/templates-grid-view.tsx",
];

const RAW = /\b(?:zinc|red|green|amber|emerald|violet|yellow|blue|gray|slate|neutral)-\d|\bbg-white\b|\btext-white\b/;

function files(path: string): string[] {
  if (statSync(path).isFile()) return [path];
  return readdirSync(path).flatMap((n) => files(join(path, n)));
}

describe("переведені сторінки без сирих кольорів", () => {
  const all = MIGRATED.flatMap((m) => files(join(SRC, m))).filter(
    (f) => /\.tsx$/.test(f) && !/\.test\./.test(f),
  );

  it("знаходить файли", () => {
    expect(all.length).toBeGreaterThan(20);
  });

  for (const f of all) {
    it(relative(SRC, f), () => {
      expect(readFileSync(f, "utf8")).not.toMatch(RAW);
    });
  }
});
