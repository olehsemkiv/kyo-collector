import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { THEME_COLOR_DARK, THEME_COLOR_LIGHT } from "./theme-colors";

describe("theme-color збігається з --bg", () => {
  it("light-dark(...) у globals.css", () => {
    const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
    const m = /--bg:\s*light-dark\(\s*(#[0-9a-f]{6})\s*,\s*(#[0-9a-f]{6})\s*\)/i.exec(css);
    expect(m).not.toBeNull();
    expect(THEME_COLOR_LIGHT.toLowerCase()).toBe(m![1].toLowerCase());
    expect(THEME_COLOR_DARK.toLowerCase()).toBe(m![2].toLowerCase());
  });
});
