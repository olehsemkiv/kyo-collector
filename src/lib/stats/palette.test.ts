import { describe, expect, it } from "vitest";
import { CHART_COLORS, COLOR_NONE, COLOR_OTHER } from "./palette";

function lin(c: number) {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}
function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}
export function contrastVsWhite(hex: string) {
  return 1.05 / (luminance(hex) + 0.05);
}

describe("palette", () => {
  it("8 різних валідних hex-кольорів", () => {
    expect(CHART_COLORS).toHaveLength(8);
    expect(new Set(CHART_COLORS.map((c) => c.toUpperCase())).size).toBe(8);
    for (const c of CHART_COLORS) expect(c).toMatch(/^#[0-9A-Fa-f]{6}$/);
  });
  it("нейтральні кольори зарезервовані (не входять у палітру й різні)", () => {
    const set = new Set(CHART_COLORS.map((c) => c.toUpperCase()));
    expect(set.has(COLOR_NONE.toUpperCase())).toBe(false);
    expect(set.has(COLOR_OTHER.toUpperCase())).toBe(false);
    expect(COLOR_NONE.toUpperCase()).not.toBe(COLOR_OTHER.toUpperCase());
  });
  it("нейтральні мають контраст ≥ 3:1 до білого й помітно відрізняються один від одного", () => {
    expect(contrastVsWhite(COLOR_NONE)).toBeGreaterThanOrEqual(3);
    expect(contrastVsWhite(COLOR_OTHER)).toBeGreaterThanOrEqual(3);
    const a = luminance(COLOR_NONE);
    const b = luminance(COLOR_OTHER);
    const between = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    expect(between).toBeGreaterThanOrEqual(1.5);
  });
  for (const c of CHART_COLORS) {
    it(`контраст ${c} до білого >= 3:1`, () => {
      const ratio = contrastVsWhite(c);
      console.log(`contrast ${c} = ${ratio.toFixed(2)}`);
      expect(ratio).toBeGreaterThanOrEqual(3);
    });
  }
});
