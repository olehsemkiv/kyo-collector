import { describe, expect, it } from "vitest";
import { captionSimilarity, MAX_SIMILAR, normalizeCaption, rankSimilarCards } from "./similar";

const c = (caption: string, created_at = "2026-01-01T00:00:00Z") => ({ caption, created_at });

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

describe("rankSimilarCards (граничні)", () => {
  it("порожній список кандидатів", () => {
    expect(rankSimilarCards([], "x")).toEqual({ exact: [], similar: [] });
    expect(rankSimilarCards([], "")).toEqual({ exact: [], similar: [] });
  });
  it("підпис лише з пробілів/крапок = порожній", () => {
    const r = rankSimilarCards([c("a")], " . ");
    expect(r.exact).toEqual([]);
    expect(r.similar).toHaveLength(1);
  });
  it("регістр/пробіли/кирилиця дають exact", () => {
    const r = rankSimilarCards([c("  ВЕР.  А "), c("ver a")], "вер а");
    expect(r.exact.map((x) => x.caption)).toEqual(["  ВЕР.  А "]);
    expect(r.similar.map((x) => x.caption)).toEqual(["ver a"]);
  });
  it("порожній підпис кандидата не потрапляє в exact для непорожньої цілі", () => {
    const r = rankSimilarCards([c("")], "x");
    expect(r.exact).toEqual([]);
  });
  it("exact: нові першими", () => {
    const r = rankSimilarCards(
      [c("A", "2026-01-01T00:00:00Z"), c("a", "2026-03-01T00:00:00Z"), c("A.", "2026-02-01T00:00:00Z")],
      "a",
    );
    expect(r.exact.map((x) => x.created_at)).toEqual([
      "2026-03-01T00:00:00Z",
      "2026-02-01T00:00:00Z",
      "2026-01-01T00:00:00Z",
    ]);
  });
  it("ліміт 8 лише на exact: similar порожній", () => {
    const many = Array.from({ length: 12 }, (_, i) => c("same", `2026-01-${String(i + 1).padStart(2, "0")}T00:00:00Z`));
    const r = rankSimilarCards([...many, c("other-zzz")], "same");
    expect(r.exact).toHaveLength(MAX_SIMILAR);
    expect(r.similar).toEqual([]);
  });
  it("ліміт ділиться: exact + similar = 8", () => {
    const ex = Array.from({ length: 3 }, () => c("same"));
    const sim = Array.from({ length: 20 }, (_, i) => c(`same x${i}`));
    const r = rankSimilarCards([...ex, ...sim], "same");
    expect(r.exact).toHaveLength(3);
    expect(r.similar).toHaveLength(5);
  });
  it("стабільність: однакова схожість і дата зберігають вхідний порядок", () => {
    const items = ["q1", "q2", "q3", "q4"].map((n) => c(n));
    const r = rankSimilarCards(items, "zzz");
    expect(r.similar.map((x) => x.caption)).toEqual(["q1", "q2", "q3", "q4"]);
    const r0 = rankSimilarCards(items, "");
    expect(r0.similar.map((x) => x.caption)).toEqual(["q1", "q2", "q3", "q4"]);
  });
  it("не мутує вхідний масив", () => {
    const items = [c("b", "2026-01-01T00:00:00Z"), c("a", "2026-02-01T00:00:00Z")];
    const copy = [...items];
    rankSimilarCards(items, "");
    rankSimilarCards(items, "a");
    expect(items).toEqual(copy);
  });
  it("зберігає додаткові поля", () => {
    const r = rankSimilarCards([{ ...c("a"), id: "1" }], "a");
    expect(r.exact[0].id).toBe("1");
  });
  it("вища схожість раніше за новішу дату", () => {
    const r = rankSimilarCards(
      [c("zzz", "2026-12-01T00:00:00Z"), c("pob soundwave", "2026-01-01T00:00:00Z")],
      "soundwave",
    );
    expect(r.similar[0].caption).toBe("pob soundwave");
  });
});
