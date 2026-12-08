import { describe, expect, it } from "vitest";
import { captionSimilarity, normalizeCaption } from "./similar";

describe("normalizeCaption", () => {
  it("згортає регістр, крапки, дефіси й пробіли", () => {
    expect(normalizeCaption(" Ver.A ")).toBe(normalizeCaption("ver a"));
    expect(normalizeCaption("POB__Sound-wave")).toBe("pob sound wave");
  });
});

describe("captionSimilarity", () => {
  it("exact = 1, contains = 0.7, без спільного = 0", () => {
    expect(captionSimilarity("Ver. A", "ver a")).toBe(1);
    expect(captionSimilarity("POB Soundwave", "Soundwave")).toBe(0.7);
    expect(captionSimilarity("abc", "xyz")).toBe(0);
    expect(captionSimilarity("", "xyz")).toBe(0);
  });
  it("спільні слова дають проміжне значення", () => {
    const s = captionSimilarity("pob soundwave ver", "pob lucky draw");
    expect(s).toBeGreaterThan(0);
    expect(s).toBeLessThan(0.7);
  });
});
