import { describe, expect, it } from "vitest";
import { contrast } from "@/lib/design/wcag";
import { deltaE, hexToOk } from "@/lib/color/oklab";
import { assignSliceColors, chartColorFromCover, MIN_CHROMA, MIN_CONTRAST, MIN_DELTA_E } from "./cover-colors";
import { CHART_COLORS, CHART_SURFACES, COLOR_NONE, COLOR_OTHER } from "./palette";

const INPUTS = [
  "#ff0000", "#00ff00", "#0000ff", "#ffff00", "#ff00ff", "#00ffff", "#ffa500", "#800080",
  "#000080", "#ffc0cb", "#add8e6", "#90ee90", "#ff69b4", "#8b0000", "#ffdab9", "#7fffd4",
  "#e6e6fa", "#2f4f4f", "#d2691e", "#f08080",
];

describe("chartColorFromCover", () => {
  it("результат завжди має контраст ≥ 3:1 до обох поверхонь", () => {
    for (const c of INPUTS) {
      const out = chartColorFromCover(c);
      if (out === null) {
        // null лише для майже сірих (хрома нижче порогу), напр. лавандовий #e6e6fa
        expect(Math.hypot(hexToOk(c)!.a, hexToOk(c)!.b), c).toBeLessThan(MIN_CHROMA);
        continue;
      }
      expect(out!, c).toMatch(/^#[0-9a-f]{6}$/);
      expect(contrast(out!, CHART_SURFACES.light), c).toBeGreaterThanOrEqual(MIN_CONTRAST);
      expect(contrast(out!, CHART_SURFACES.dark), c).toBeGreaterThanOrEqual(MIN_CONTRAST);
    }
  });
  it("більшість яскравих кольорів дають результат", () => {
    expect(INPUTS.filter((c) => chartColorFromCover(c) !== null).length).toBeGreaterThanOrEqual(18);
  });
  it("сіре / чорно-біле -> null", () => {
    for (const c of ["#ffffff", "#000000", "#808080", "#cccccc", "#222222"]) expect(chartColorFromCover(c), c).toBeNull();
  });
  it("некоректний hex -> null", () => {
    expect(chartColorFromCover("red")).toBeNull();
    expect(chartColorFromCover("#fff")).toBeNull();
  });
  it("зберігає тон: червоний лишається червонуватим", () => {
    const out = hexToOk(chartColorFromCover("#ff3030")!)!;
    expect(out.a).toBeGreaterThan(0.05);
  });
  it("колір, що вже підходить, не змінюється", () => {
    expect(chartColorFromCover(CHART_COLORS[0].toLowerCase())).toBe(CHART_COLORS[0].toLowerCase());
  });
  it("детермінований", () => {
    expect(chartColorFromCover("#ffff00")).toBe(chartColorFromCover("#ffff00"));
  });
});

describe("assignSliceColors", () => {
  const item = (key: string) => ({ key, kind: "item" as const });

  it("два майже однакові сусіди -> другий інший (ΔE ≥ порогу)", () => {
    const m = assignSliceColors([item("a"), item("b")], new Map([["a", "#e0301e"], ["b", "#e1311f"]]));
    expect(m.get("a")).toBeDefined();
    expect(m.get("b")).toBeDefined();
    expect(deltaE(hexToOk(m.get("a")!)!, hexToOk(m.get("b")!)!)).toBeGreaterThanOrEqual(MIN_DELTA_E - 1e-9);
  });
  it("усі призначені кольори відрізняються від «Інше»/«Решта» і мають контраст", () => {
    const keys = Array.from({ length: 8 }, (_, i) => `k${i}`);
    const covers = new Map(keys.map((k, i) => [k, INPUTS[i * 2]]));
    const m = assignSliceColors(keys.map(item), covers);
    for (const [, c] of m) {
      for (const n of [COLOR_NONE, COLOR_OTHER]) {
        expect(deltaE(hexToOk(c)!, hexToOk(n)!)).toBeGreaterThanOrEqual(MIN_DELTA_E - 1e-9);
      }
      expect(contrast(c, CHART_SURFACES.light)).toBeGreaterThanOrEqual(MIN_CONTRAST);
      expect(contrast(c, CHART_SURFACES.dark)).toBeGreaterThanOrEqual(MIN_CONTRAST);
    }
  });
  it("без кольору / сірі -> палітра без повторів", () => {
    const m = assignSliceColors([item("a"), item("b"), item("c")], new Map([["a", null], ["b", "#808080"]]));
    const vals = [...m.values()];
    expect(new Set(vals).size).toBe(3);
    for (const v of vals) expect(CHART_COLORS as readonly string[]).toContain(v);
  });
  it("«Інше» і «Решта» не отримують кольору (їх малює toSlices)", () => {
    const m = assignSliceColors(
      [item("a"), { key: "none", kind: "none" }, { key: "other", kind: "other" }],
      new Map([["a", "#e0301e"]]),
    );
    expect([...m.keys()]).toEqual(["a"]);
  });
  it("детермінована й не мутує вхід", () => {
    const items = [item("a"), item("b")];
    const covers = new Map([["a", "#3050e0"], ["b", "#3151e1"]]);
    const one = assignSliceColors(items, covers);
    const two = assignSliceColors(items, covers);
    expect([...one]).toEqual([...two]);
    expect(items).toHaveLength(2);
  });
});

describe("assignSliceColors: більше однакових, ніж у палітрі", () => {
  it("12 альбомів без кольору: усі кольори різні й мають контраст", () => {
    const items = Array.from({ length: 12 }, (_, i) => ({ key: `k${i}`, kind: "item" as const }));
    const m = assignSliceColors(items, new Map());
    const vals = [...m.values()];
    expect(new Set(vals).size).toBe(12);
    for (const v of vals) {
      expect(contrast(v, CHART_SURFACES.light)).toBeGreaterThanOrEqual(MIN_CONTRAST);
      expect(contrast(v, CHART_SURFACES.dark)).toBeGreaterThanOrEqual(MIN_CONTRAST);
    }
  });
});
