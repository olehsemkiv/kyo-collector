import { describe, expect, it } from "vitest";
import { validateTemplatePayload, validateTitleDescription } from "./validation";

const C1 = "11111111-1111-4111-8111-111111111111";
const C2 = "22222222-2222-4222-8222-222222222222";
const ALB = "33333333-3333-4333-8333-333333333333";
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const sec = (cards: string[] = [], title = "S") => ({ title, album_id: null, card_ids: cards });
const ok = (raw: unknown) => {
  const r = validateTemplatePayload(raw);
  if (!r.ok) throw new Error(r.errors.join("; "));
  return r.data;
};
const errs = (raw: unknown) => {
  const r = validateTemplatePayload(raw);
  if (r.ok) throw new Error("expected errors");
  return r.errors;
};

describe("validateTemplatePayload", () => {
  it("валідний payload: trim назви, порожній масив розділів дозволений", () => {
    expect(ok({ title: "  IVE   ", description: "", sections: [] })).toEqual({
      title: "IVE",
      description: null,
      sections: [],
    });
  });

  it("назва: порожня / 101 символ / не рядок", () => {
    expect(errs({ title: "  ", sections: [] })[0]).toMatch(/Назва/);
    expect(errs({ title: "я".repeat(101), sections: [] })[0]).toMatch(/Назва/);
    expect(errs({ title: 5, sections: [] })[0]).toMatch(/Назва/);
    expect(ok({ title: "я".repeat(100), sections: [] }).title).toHaveLength(100);
  });

  it("опис: пробіли -> null, CRLF -> LF, 501 -> помилка", () => {
    expect(ok({ title: "T", description: "  ", sections: [] }).description).toBeNull();
    expect(ok({ title: "T", description: "a\r\nb", sections: [] }).description).toBe("a\nb");
    expect(errs({ title: "T", description: "x".repeat(501), sections: [] })[0]).toMatch(/Опис/);
    expect(ok({ title: "T", description: "x".repeat(500), sections: [] }).description).toHaveLength(500);
  });

  it("не-об'єкт і не-масив розділів", () => {
    expect(errs(null)).toEqual(["Некоректні дані"]);
    expect(errs([])).toEqual(["Некоректні дані"]);
    expect(errs({ title: "T", sections: "x" })[0]).toMatch(/Розділи/);
    expect(errs({ title: "T" })[0]).toMatch(/Розділи/);
  });

  it("розділ: назва, uuid у нижньому регістрі, помилки з номером розділу", () => {
    const d = ok({
      title: "T",
      sections: [{ title: " A ", album_id: ALB.toUpperCase(), card_ids: [C1.toUpperCase()] }],
    });
    expect(d.sections[0]).toEqual({ title: "A", album_id: ALB, card_ids: [C1] });
    expect(errs({ title: "T", sections: [sec(), sec([], " ")] })[0]).toMatch(/^Розділ 2:/);
    expect(errs({ title: "T", sections: [sec(["nope"])] })[0]).toMatch(/Розділ 1:/);
    expect(errs({ title: "T", sections: [{ title: "A", card_ids: "x" }] })[0]).toMatch(/Розділ 1/);
    expect(errs({ title: "T", sections: ["x"] })[0]).toMatch(/Розділ 1/);
  });

  it("album_id: null / '' -> null; ін'єкція -> помилка", () => {
    expect(ok({ title: "T", sections: [{ title: "A", album_id: "", card_ids: [] }] }).sections[0].album_id).toBeNull();
    expect(
      errs({ title: "T", sections: [{ title: "A", album_id: "x) or 1=1", card_ids: [] }] })[0],
    ).toMatch(/альбом/);
    expect(errs({ title: "T", sections: [{ title: "A", album_id: 5, card_ids: [] }] })[0]).toMatch(/альбом/);
  });

  it("ліміти: 51 розділ, 101 картка, 1001 загалом, дубль", () => {
    expect(errs({ title: "T", sections: Array.from({ length: 51 }, () => sec()) })[0]).toMatch(/50/);
    expect(ok({ title: "T", sections: Array.from({ length: 50 }, () => sec()) }).sections).toHaveLength(50);
    expect(errs({ title: "T", sections: [sec(Array.from({ length: 101 }, (_, i) => uuid(i)))] })[0]).toMatch(
      /Розділ 1: не більше 100/,
    );
    const eleven = Array.from({ length: 11 }, (_, s) =>
      sec(Array.from({ length: 91 }, (_, i) => uuid(s * 100 + i + 1))),
    ); // 1001 картка
    expect(errs({ title: "T", sections: eleven })[0]).toMatch(/1000/);
    expect(errs({ title: "T", sections: [sec([C1]), sec([C2, C1.toUpperCase()])] })[0]).toMatch(
      /Розділ 2: картка вже є/,
    );
  });
});

describe("validateTitleDescription (спільний хелпер)", () => {
  it("нормалізує назву й опис, збирає помилки в переданий масив", () => {
    const errors: string[] = [];
    expect(validateTitleDescription({ title: "  A   B ", description: " текст \r\n" }, errors)).toEqual({
      title: "A B",
      description: "текст",
    });
    expect(errors).toEqual([]);
    expect(validateTitleDescription({ title: 1, description: 2 }, errors).title).toBe("");
    expect(errors).toHaveLength(2);
  });
});
