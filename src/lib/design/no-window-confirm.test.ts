import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(process.cwd(), "src");

function files(path: string): string[] {
  if (statSync(path).isFile()) return [path];
  return readdirSync(path).flatMap((n) => files(join(path, n)));
}

describe("немає window.confirm / confirm() у src/", () => {
  const all = files(SRC).filter(
    (f) => /\.(ts|tsx)$/.test(f) && !/\.test\.(ts|tsx)$/.test(f),
  );
  it("використовуємо ConfirmDialog/ConfirmForm замість нативного діалогу", () => {
    const bad: string[] = [];
    for (const f of all) {
      const text = readFileSync(f, "utf8");
      // window.confirm( або голий виклик confirm( (не ім'я на кшталт onConfirm( / confirmLeave()
      if (/\bwindow\.confirm\s*\(/.test(text) || /(?<![\w.$])confirm\s*\(/.test(text)) {
        bad.push(relative(SRC, f));
      }
    }
    expect(bad).toEqual([]);
  });
});
