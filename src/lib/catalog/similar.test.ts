import { describe, expect, it } from "vitest";
import { captionSimilarity, MAX_SIMILAR, normalizeCaption, rankSimilarCards } from "./similar";

const c = (caption: string, created_at = "2026-01-01T00:00:00Z") => ({ caption, created_at });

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

describe("rankSimilarCards", () => {
  it("точний збіг іде в exact", () => {
    const r = rankSimilarCards([c("Ver. A"), c("Other")], "ver a");
    expect(r.exact.map((x) => x.caption)).toEqual(["Ver. A"]);
    expect(r.similar.map((x) => x.caption)).toEqual(["Other"]);
  });
  it("містить-підпис вище за інші", () => {
    const r = rankSimilarCards([c("Zzz"), c("POB Soundwave")], "Soundwave");
    expect(r.exact).toEqual([]);
    expect(r.similar[0].caption).toBe("POB Soundwave");
  });
  it("ліміт і порожній підпис (за датою)", () => {
    const many = Array.from({ length: 20 }, (_, i) => c(`c${i}`, `2026-01-${String(i + 1).padStart(2, "0")}T00:00:00Z`));
    const r = rankSimilarCards(many, "");
    expect(r.exact).toEqual([]);
    expect(r.similar).toHaveLength(MAX_SIMILAR);
    expect(r.similar[0].caption).toBe("c19");
    const r2 = rankSimilarCards(many, "c1");
    expect(r2.exact.length + r2.similar.length).toBeLessThanOrEqual(MAX_SIMILAR);
  });
});
