import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const src = readFileSync(join(process.cwd(), "src/components/stats/profile-view.tsx"), "utf8");

describe("profile-view: без посилання на налаштування", () => {
  it("не містить href=\"/settings\" і підпису «Налаштування»", () => {
    expect(src).not.toContain('href="/settings"');
    expect(src).not.toContain("Налаштування");
  });
});
