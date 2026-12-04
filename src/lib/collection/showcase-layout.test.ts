import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { showcaseLayout, showcaseTilt } from "./showcase-layout";

const source = readFileSync(join(process.cwd(), "src/lib/collection/showcase-layout.ts"), "utf8");

describe("showcaseLayout: режим", () => {
  it("0/1 -> solo, 2 -> pair, 3 -> trio, 4 -> quad", () => {
    expect(showcaseLayout(0).mode).toBe("solo");
    expect(showcaseLayout(1).mode).toBe("solo");
    expect(showcaseLayout(2).mode).toBe("pair");
    expect(showcaseLayout(3).mode).toBe("trio");
    expect(showcaseLayout(4).mode).toBe("quad");
  });

  it("поза межами затискається: >4 як 4, від'ємні/NaN як 0", () => {
    for (const v of [-1, -3, Number.NaN, Number.NEGATIVE_INFINITY, 0.9]) {
      expect(showcaseLayout(v), String(v)).toEqual(showcaseLayout(0));
    }
    for (const v of [5, 12, 99, Number.POSITIVE_INFINITY]) {
      expect(showcaseLayout(v), String(v)).toEqual(showcaseLayout(4));
    }
    expect(showcaseLayout(4.9)).toEqual(showcaseLayout(4));
  });

  it("чиста функція", () => {
    for (let n = 0; n <= 5; n++) expect(showcaseLayout(n)).toEqual(showcaseLayout(n));
  });
});

describe("showcaseLayout: вузька колонка", () => {
  it("2, 3, 4 карток -> grid-cols-2 у вузькому режимі, ряд від @xl", () => {
    for (const n of [2, 3, 4]) {
      const l = showcaseLayout(n);
      expect(l.listClass.split(" "), String(n)).toContain("grid-cols-2");
      expect(l.listClass.split(" ")).toContain("@xl:flex");
    }
  });

  it("trio: головна на всю ширину зверху (col-span-2)", () => {
    expect(showcaseLayout(3).heroClass.split(" ")).toContain("col-span-2");
    expect(showcaseLayout(3).itemClass).not.toContain("col-span");
  });

  it("solo без сітки", () => {
    const l = showcaseLayout(1);
    expect(`${l.listClass} ${l.heroClass}`).not.toMatch(/grid-cols|col-span/);
  });
});

describe("showcaseLayout: літерали", () => {
  it("класи колонок присутні у вихідному тексті (Tailwind їх згенерує)", () => {
    for (let n = 0; n <= 4; n++) {
      const l = showcaseLayout(n);
      for (const cls of `${l.listClass} ${l.heroClass} ${l.itemClass}`.split(" ")) {
        if (cls.includes("grid-cols-") || cls.includes("col-span")) expect(source, cls).toContain(cls);
      }
    }
  });

  it("більше немає режиму grid і стрічки", () => {
    expect(source).not.toContain("restListClass");
    expect(source).not.toContain("snap-x");
  });
});

describe("showcaseTilt", () => {
  it("головна -2°", () => expect(showcaseTilt(0)).toBe(-2));
  it("детермінований, |tilt| ≤ 2, цикл із шести значень", () => {
    for (let i = 0; i < 30; i++) {
      expect(showcaseTilt(i)).toBe(showcaseTilt(i));
      expect(Math.abs(showcaseTilt(i))).toBeLessThanOrEqual(2);
    }
    expect(showcaseTilt(1)).toBe(showcaseTilt(7));
    expect(new Set([1, 2, 3, 4, 5, 6].map(showcaseTilt)).size).toBe(6);
  });
});
