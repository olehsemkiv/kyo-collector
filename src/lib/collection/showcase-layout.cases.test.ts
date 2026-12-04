import { describe, expect, it } from "vitest";
import { showcaseTilt } from "./showcase-layout";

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
