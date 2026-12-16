import { describe, expect, it } from "vitest";
import { dominantColor, sanitizeCoverColor } from "./cover-color";

/** n пікселів одного кольору (RGBA). */
function px(n: number, r: number, g: number, b: number, a = 255): number[] {
  return Array.from({ length: n }, () => [r, g, b, a]).flat();
}

describe("dominantColor", () => {
  it("суцільний колір -> він сам", () => {
    expect(dominantColor(px(100, 200, 30, 40))).toBe("#c81e28");
  });
  it("70% білого тла + 30% червоного -> червоний (тло не перемагає)", () => {
    const data = [...px(700, 255, 255, 255), ...px(300, 220, 20, 30)];
    expect(dominantColor(data)).toBe("#dc141e");
  });
  it("70% чорного тла + 30% синього -> синій", () => {
    expect(dominantColor([...px(700, 0, 0, 0), ...px(300, 20, 40, 220)])).toBe("#1428dc");
  });
  it("лише біле тло без інших кольорів -> біле (є що повернути)", () => {
    expect(dominantColor(px(50, 255, 255, 255))).toBe("#ffffff");
  });
  it("прозорі піксели ігноруються", () => {
    expect(dominantColor([...px(900, 0, 255, 0, 0), ...px(10, 10, 20, 200)])).toBe("#0a14c8");
  });
  it("порожній вхід і всі прозорі -> null", () => {
    expect(dominantColor([])).toBeNull();
    expect(dominantColor(px(10, 1, 2, 3, 10))).toBeNull();
  });
  it("працює з типізованими масивами; детермінований", () => {
    const a = Uint8ClampedArray.from(px(30, 10, 200, 90));
    expect(dominantColor(a)).toBe(dominantColor(a));
    expect(dominantColor(a)).toBe("#0ac85a");
  });
  it("результат завжди #rrggbb нижнім регістром", () => {
    expect(dominantColor([...px(5, 255, 0, 255), ...px(5, 1, 2, 3)])).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe("sanitizeCoverColor", () => {
  it("лише #rrggbb нижнім регістром", () => {
    expect(sanitizeCoverColor("#a1b2c3")).toBe("#a1b2c3");
    for (const bad of ["#A1B2C3", "#fff", "red", "#a1b2c", "#a1b2c3d", "a1b2c3", "", null, undefined, 5, {}, "#a1b2c3;x"]) {
      expect(sanitizeCoverColor(bad)).toBeNull();
    }
  });
});
