import { describe, expect, it } from "vitest";
import { showcaseLayout, showcaseTilt } from "./showcase-layout";

const colsOf = (n: number) => showcaseLayout(n).outerClass.match(/@3xl:grid-cols-\d/)?.[0];

describe("showcaseLayout: кожне n з 0 до 13", () => {
  const expected: Record<number, [string, string | undefined]> = {
    0: ["solo", undefined],
    1: ["solo", undefined],
    2: ["row", undefined],
    3: ["row", undefined],
    4: ["row", undefined],
    5: ["grid", "@3xl:grid-cols-4"],
    6: ["grid", "@3xl:grid-cols-5"],
    7: ["grid", "@3xl:grid-cols-5"],
    8: ["grid", "@3xl:grid-cols-6"],
    9: ["grid", "@3xl:grid-cols-6"],
    10: ["grid", "@3xl:grid-cols-5"],
    11: ["grid", "@3xl:grid-cols-5"],
    12: ["grid", "@3xl:grid-cols-5"],
    13: ["grid", "@3xl:grid-cols-5"],
  };
  for (const [n, [mode, cols]] of Object.entries(expected)) {
    it(`n=${n}: ${mode} ${cols ?? ""}`, () => {
      const l = showcaseLayout(Number(n));
      expect(l.mode).toBe(mode);
      expect(colsOf(Number(n))).toBe(cols);
      expect(l.outerClass).not.toMatch(/undefined|NaN/);
      expect(l.heroClass.length).toBeGreaterThan(0);
      expect(l.itemClass.length).toBeGreaterThan(0);
    });
  }

  it("від'ємні, NaN, ±Infinity, дробові", () => {
    for (const v of [-1, -100, Number.NaN, Number.NEGATIVE_INFINITY, 0.9]) {
      expect(showcaseLayout(v), String(v)).toEqual(showcaseLayout(0));
    }
    expect(showcaseLayout(Number.POSITIVE_INFINITY)).toEqual(showcaseLayout(12));
    expect(showcaseLayout(4.9)).toEqual(showcaseLayout(4));
  });

  it("чиста функція: повторний виклик дає той самий результат", () => {
    for (let n = 0; n <= 13; n++) expect(showcaseLayout(n)).toEqual(showcaseLayout(n));
  });

  it("лише solo/row не містять grid-cols і col-span", () => {
    for (let n = 0; n <= 4; n++) {
      const l = showcaseLayout(n);
      expect(`${l.listClass} ${l.heroClass} ${l.itemClass}`).not.toMatch(/grid-cols|col-span/);
    }
  });
});

describe("showcaseTilt: деталі", () => {
  it("від'ємний і нульовий індекс -> -2, NaN не ламає діапазон", () => {
    expect(showcaseTilt(-5)).toBe(-2);
    expect(showcaseTilt(0)).toBe(-2);
  });
  it("решта карток ніколи не має нахилу головної й не дорівнює 0", () => {
    for (let i = 1; i <= 12; i++) {
      expect(showcaseTilt(i)).not.toBe(-2);
      expect(showcaseTilt(i)).not.toBe(0);
    }
  });
  it("цикл 6: i і i+6 однакові", () => {
    for (let i = 1; i <= 12; i++) expect(showcaseTilt(i + 6)).toBe(showcaseTilt(i));
  });
});
