import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(process.cwd(), "src");

/** Файли, де колір не залежить від теми (дані палітри / значення meta theme-color). */
const EXCEPTIONS = new Set(["lib/stats/palette.ts", "components/theme/theme-colors.ts"]);
/** Єдине дозволене сире значення: біле на фото-бейджі (не залежить від теми). */
const ALLOW_TEXT_WHITE = new Set(["components/ui/photo-badge.tsx"]);

const FAMILIES =
  "zinc|red|green|amber|emerald|violet|yellow|blue|gray|slate|neutral|stone|rose|pink|fuchsia|purple|indigo|sky|cyan|teal|lime|orange";
const RAW = new RegExp(
  [
    // палітра Tailwind із числом: bg-rose-500, text-sky-600/40
    String.raw`\b(?:${FAMILIES})-\d`,
    // чорний/білий у кольорових утилітах: bg-white, text-black/50, border-white
    String.raw`\b(?:bg|text|border|ring|fill|stroke|from|to|via|divide|outline|decoration|shadow|accent|caret)-(?:white|black)\b`,
    // hex в атрибутах SVG: fill="#fff"
    String.raw`(?:stroke|fill)="#[0-9a-fA-F]`,
    // довільні значення Tailwind: bg-[#123456]
    String.raw`\[#[0-9a-fA-F]{3,8}\]`,
    // hex-рядок у стилі/пропсах: color: "#fff"
    String.raw`["'\x60]#[0-9a-fA-F]{3,8}["'\x60]`,
    // кольорові функції та довільні кольорові значення Tailwind
    String.raw`\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb)\(`,
    String.raw`\[(?:color|rgba?|hsla?|oklch):`,
    String.raw`\[(?:rgba?|hsla?|oklch)\(`,
  ].join("|"),
);

function files(path: string): string[] {
  if (statSync(path).isFile()) return [path];
  return readdirSync(path).flatMap((n) => files(join(path, n)));
}

describe("жодних сирих кольорів у src/", () => {
  const all = files(SRC).filter(
    (f) =>
      /\.tsx?$/.test(f) &&
      !/\.test\./.test(f) &&
      !EXCEPTIONS.has(relative(SRC, f).replaceAll("\\", "/")),
  );

  it("знаходить файли", () => {
    expect(all.length).toBeGreaterThan(100);
  });

  for (const f of all) {
    const rel = relative(SRC, f).replaceAll("\\", "/");
    it(rel, () => {
      let text = readFileSync(f, "utf8");
      if (ALLOW_TEXT_WHITE.has(rel)) text = text.replaceAll("text-white", "");
      expect(text).not.toMatch(RAW);
    });
  }

  it("старі стилі фокуса (focus:ring) не використовуються", () => {
    for (const f of all) expect(readFileSync(f, "utf8")).not.toMatch(/focus:ring/);
  });
});
