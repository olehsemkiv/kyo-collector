import { describe, expect, it } from "vitest";
import { CATALOG_MATCHES_LIMIT, matchFilters, matchesKey, splitTruncated } from "./catalog-matches-query";

describe("matchFilters (поступовий фільтр)", () => {
  it("без гурту — немає фільтрів", () => {
    expect(matchFilters("", ["m"], "a")).toEqual([]);
  });
  it("лише гурт", () => {
    expect(matchFilters("g", [], "")).toEqual([{ op: "eq", column: "group_id", value: "g" }]);
  });
  it("гурт + одна учасниця: cs {id} (її картки й юніти з нею)", () => {
    expect(matchFilters("g", ["m"], "")).toEqual([
      { op: "eq", column: "group_id", value: "g" },
      { op: "cs", column: "member_ids", values: ["m"] },
    ]);
  });
  it("юніт: cs з усіма вибраними, унікально й відсортовано", () => {
    const f = matchFilters("g", ["b", "a", "b"], "");
    expect(f[1]).toEqual({ op: "cs", column: "member_ids", values: ["a", "b"] });
  });
  it("гурт + альбом (без учасниць не фільтрує за порожнім масивом)", () => {
    expect(matchFilters("g", [], "a")).toEqual([
      { op: "eq", column: "group_id", value: "g" },
      { op: "eq", column: "album_id", value: "a" },
    ]);
  });
  it("усе обрано", () => {
    expect(matchFilters("g", ["m"], "a").map((f) => f.column)).toEqual(["group_id", "member_ids", "album_id"]);
  });
});

describe("matchesKey", () => {
  it("порожній без гурту, інакше змінюється з кожним полем", () => {
    expect(matchesKey("", ["m"], "a")).toBe("");
    const keys = new Set([
      matchesKey("g", [], ""),
      matchesKey("g", ["m"], ""),
      matchesKey("g", ["m", "n"], ""),
      matchesKey("g", [], "m"),
      matchesKey("g", ["m"], "a"),
    ]);
    expect(keys.size).toBe(5);
  });
  it("не залежить від порядку й дублікатів учасниць", () => {
    expect(matchesKey("g", ["b", "a", "a"], "")).toBe(matchesKey("g", ["a", "b"], ""));
  });
});

describe("splitTruncated", () => {
  const mk = (n: number) => Array.from({ length: n }, (_, i) => i);
  it("ліміт 60", () => expect(CATALOG_MATCHES_LIMIT).toBe(60));
  it("рівно ліміт — не обрізано", () => {
    expect(splitTruncated(mk(60))).toMatchObject({ truncated: false });
    expect(splitTruncated(mk(60)).rows).toHaveLength(60);
  });
  it("ліміт + 1 — обрізано до ліміту, порядок збережено", () => {
    const r = splitTruncated(mk(61));
    expect(r.truncated).toBe(true);
    expect(r.rows).toHaveLength(60);
    expect(r.rows[59]).toBe(59);
  });
  it("порожньо", () => {
    expect(splitTruncated([])).toEqual({ rows: [], truncated: false });
  });
});
