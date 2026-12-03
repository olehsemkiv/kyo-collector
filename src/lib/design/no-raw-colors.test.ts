import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(process.cwd(), "src");

/** Файли й теки, переведені на токени (7e). Список росте з кожним під-етапом; у 7f — весь `src/`. */
const MIGRATED = [
  "app/(app)/add",
  "app/(app)/cards",
  "app/(app)/catalog",
  "app/(app)/home-profile.tsx",
  "app/(app)/groups",
  "app/(app)/templates",
  "app/(app)/u",
  "components/collection",
  "components/groups",
  "components/stats",
  "components/templates",
];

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
  ].join("|"),
);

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
