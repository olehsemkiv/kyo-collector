import { describe, expect, it } from "vitest";
import { contrast } from "@/lib/design/wcag";
import { CHART_COLORS, CHART_SURFACES, COLOR_NONE, COLOR_OTHER } from "./palette";

const surfaces = Object.entries(CHART_SURFACES);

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
  it("нейтральні різняться між собою ≥ 1.5:1", () => {
    expect(contrast(COLOR_NONE, COLOR_OTHER)).toBeGreaterThanOrEqual(1.5);
  });
  for (const [theme, surface] of surfaces) {
    for (const c of [...CHART_COLORS, COLOR_NONE, COLOR_OTHER]) {
      it(`контраст ${c} до поверхні ${theme} (${surface}) ≥ 3:1`, () => {
        expect(contrast(c, surface)).toBeGreaterThanOrEqual(3);
      });
    }
  }
});
