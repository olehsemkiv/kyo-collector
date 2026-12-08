import { describe, expect, it } from "vitest";
import { captionSimilarity, normalizeCaption } from "./similar";

describe("normalizeCaption (граничні)", () => {
  it("порожній, лише пробіли й лише розділювачі -> порожньо", () => {
    expect(normalizeCaption("")).toBe("");
    expect(normalizeCaption("   \t ")).toBe("");
    expect(normalizeCaption(" . - _ ")).toBe("");
  });
  it("кирилиця: регістр і пробіли", () => {
    expect(normalizeCaption("  ПОБ   Саундвейв ")).toBe("поб саундвейв");
  });
  it("NFKC: повноширинні символи", () => {
    expect(normalizeCaption("ＶＥＲ　Ａ")).toBe("ver a");
  });
  it("ідемпотентна", () => {
    const once = normalizeCaption("Ver.A__X-Y");
    expect(normalizeCaption(once)).toBe(once);
  });
  it("кирилиця і латиниця не змішуються (схожа літера А)", () => {
    expect(normalizeCaption("A")).not.toBe(normalizeCaption("\u0410"));
  });
});

describe("captionSimilarity (граничні)", () => {
  it("симетрична", () => {
    const pairs: [string, string][] = [["pob soundwave", "soundwave"], ["a b c", "b c d"], ["x", "y"]];
    for (const [a, b] of pairs) expect(captionSimilarity(a, b)).toBe(captionSimilarity(b, a));
  });
  it("обидва порожні -> 0", () => {
    expect(captionSimilarity("", "")).toBe(0);
    expect(captionSimilarity("...", "---")).toBe(0);
  });
  it("кирилиця: точний і містить", () => {
    expect(captionSimilarity("Саундвейв", "саундвейв")).toBe(1);
    expect(captionSimilarity("ПОБ саундвейв", "саундвейв")).toBe(0.7);
  });
  it("Jaccard: 1 спільне з 3 унікальних = 0.2", () => {
    expect(captionSimilarity("a b", "b c")).toBeCloseTo((1 / 3) * 0.6, 10);
  });
  it("лише проміжні значення < 0.7 без вкладення", () => {
    expect(captionSimilarity("aa bb cc", "bb dd")).toBeLessThan(0.7);
  });
});
