import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrast } from "@/lib/design/wcag";
import {
  BRAND_ICON_FROM,
  BRAND_ICON_INK,
  BRAND_ICON_TO,
  THEME_COLOR_DARK,
  THEME_COLOR_LIGHT,
} from "./theme-colors";

describe("theme-color збігається з --bg", () => {
  it("light-dark(...) у globals.css", () => {
    const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
    const m = /--bg:\s*light-dark\(\s*(#[0-9a-f]{6})\s*,\s*(#[0-9a-f]{6})\s*\)/i.exec(css);
    expect(m).not.toBeNull();
    expect(THEME_COLOR_LIGHT.toLowerCase()).toBe(m![1].toLowerCase());
    expect(THEME_COLOR_DARK.toLowerCase()).toBe(m![2].toLowerCase());
  });
});

describe("колір іконки сайту", () => {
  const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
  const dark = (name: string) => {
    const m = new RegExp(String.raw`--${name}:\s*light-dark\(\s*#[0-9a-f]{6}\s*,\s*(#[0-9a-f]{6})\s*\)`, "i").exec(css);
    return m![1].toLowerCase();
  };
  it("збігається з темними --accent, --accent-hover, --on-accent", () => {
    expect(BRAND_ICON_FROM).toBe(dark("accent"));
    expect(BRAND_ICON_TO).toBe(dark("accent-hover"));
    expect(BRAND_ICON_INK).toBe(dark("on-accent"));
  });
  it("контраст тексту на початку градієнта ≥ 4.5", () => {
    expect(contrast(BRAND_ICON_INK, BRAND_ICON_FROM)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("файли іконок", () => {
  const exists = (p: string) => existsSync(join(process.cwd(), p));
  it("favicon.ico видалено, icon/apple-icon існують без hex-кольорів", () => {
    expect(exists("src/app/favicon.ico")).toBe(false);
    for (const f of ["src/app/icon.tsx", "src/app/apple-icon.tsx"]) {
      expect(exists(f)).toBe(true);
      expect(readFileSync(join(process.cwd(), f), "utf8")).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    }
  });
});
