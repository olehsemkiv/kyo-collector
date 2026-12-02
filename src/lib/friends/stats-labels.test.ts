import { describe, expect, it } from "vitest";
import { countsLabel } from "@/lib/stats/slices";

describe("countsLabel у контексті бічної панелі", () => {
  it("11–14 -> «карток»", () => {
    for (const n of [11, 12, 13, 14]) expect(countsLabel({ cards: n, copies: n })).toBe(`${n} карток`);
  });
  it("21, 22, 25", () => {
    expect(countsLabel({ cards: 21, copies: 21 })).toBe("21 картка");
    expect(countsLabel({ cards: 22, copies: 22 })).toBe("22 картки");
    expect(countsLabel({ cards: 25, copies: 25 })).toBe("25 карток");
  });
  it("копії лише якщо відрізняються", () => {
    expect(countsLabel({ cards: 11, copies: 12 })).toBe("11 карток · 12 копій");
  });
});
