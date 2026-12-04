import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { showcaseLayout, showcaseTilt } from "./showcase-layout";

const source = readFileSync(join(process.cwd(), "src/lib/collection/showcase-layout.ts"), "utf8");

describe("showcaseLayout: режим", () => {
  it("1 -> solo, 2..4 -> row, 5..12 -> grid", () => {
    expect(showcaseLayout(1).mode).toBe("solo");
    for (const n of [2, 3, 4]) expect(showcaseLayout(n).mode, String(n)).toBe("row");
    for (let n = 5; n <= 12; n++) expect(showcaseLayout(n).mode, String(n)).toBe("grid");
  });

  it("поза межами не падає: 0 -> solo, >12 -> як 12", () => {
    expect(showcaseLayout(0).mode).toBe("solo");
    expect(showcaseLayout(-3).mode).toBe("solo");
    expect(showcaseLayout(Number.NaN).mode).toBe("solo");
    expect(showcaseLayout(13)).toEqual(showcaseLayout(12));
    expect(showcaseLayout(99)).toEqual(showcaseLayout(12));
  });
});

describe("showcaseLayout: колонки десктопа", () => {
  const cols: Record<number, string> = {
    5: "@3xl:grid-cols-4",
    6: "@3xl:grid-cols-5",
    7: "@3xl:grid-cols-5",
    8: "@3xl:grid-cols-6",
    9: "@3xl:grid-cols-6",
    10: "@3xl:grid-cols-5",
    11: "@3xl:grid-cols-5",
    12: "@3xl:grid-cols-5",
  };
  for (const [n, cls] of Object.entries(cols)) {
    it(`${n} карток -> ${cls}`, () => {
      const l = showcaseLayout(Number(n));
      expect(l.outerClass.split(" ")).toContain(cls);
      expect(l.outerClass.split(" ")).toContain("@xl:grid-cols-4");
      expect(l.outerClass).not.toMatch(/@3xl:grid-cols-4 @3xl:grid-cols-4|@xl:grid-cols-4 @xl:grid-cols-4/);
    });
  }

  it("головна в сітці займає 2×2 від @xl", () => {
    const hero = showcaseLayout(9).heroClass;
    expect(hero).toContain("@xl:col-span-2 @xl:row-span-2");
    expect(showcaseLayout(9).itemClass).not.toContain("col-span");
  });
});

describe("showcaseLayout: телефон", () => {
  it("grid: на телефоні колонка (головна окремо), від @xl — сітка; обидва <ul> стають contents", () => {
    const l = showcaseLayout(8);
    expect(l.outerClass).toContain("flex-col");
    expect(l.outerClass).toContain("@xl:grid");
    expect(l.listClass).toBe("contents");
    expect(l.restListClass).toContain("@xl:contents");
  });

  it("стрічка решти: прокрутка зі snap лише на телефоні, запас знизу для ореолу", () => {
    const { restListClass } = showcaseLayout(8);
    for (const c of ["overflow-x-auto", "snap-x", "snap-mandatory", "-mx-5", "px-5", "pb-10"]) {
      expect(restListClass.split(" "), c).toContain(c);
    }
  });

  it("solo й row не прокручуються й без другого списку", () => {
    for (const n of [1, 2, 4]) {
      const l = showcaseLayout(n);
      expect(l.listClass).not.toContain("overflow-x-auto");
      expect(l.restListClass).toBe("");
    }
    expect(showcaseLayout(3).listClass).toContain("flex-wrap");
  });

  it("головна не в стрічці (без snap-start), решта в стрічці зі snap-start", () => {
    const l = showcaseLayout(6);
    expect(l.heroClass).not.toContain("snap-start");
    expect(l.itemClass).toContain("snap-start");
  });
});

describe("showcaseLayout: літерали", () => {
  it("усі класи колонок присутні у вихідному тексті (Tailwind їх згенерує)", () => {
    for (const c of ["@3xl:grid-cols-4", "@3xl:grid-cols-5", "@3xl:grid-cols-6", "@xl:grid-cols-4"]) {
      expect(source).toContain(c);
    }
    for (let n = 1; n <= 12; n++) {
      const l = showcaseLayout(n);
      for (const cls of `${l.outerClass} ${l.listClass} ${l.restListClass} ${l.heroClass} ${l.itemClass}`.split(" ")) {
        if (cls.includes("grid-cols-")) expect(source, cls).toContain(cls);
      }
    }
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
