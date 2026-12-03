import { describe, expect, it } from "vitest";
import { validateTemplatePayload } from "./validation";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const sec = (cards: string[] = [], title = "S", album_id: unknown = null) => ({ title, album_id, card_ids: cards });
const errs = (raw: unknown) => {
  const r = validateTemplatePayload(raw);
  if (r.ok) throw new Error("expected errors");
  return r.errors;
};
const okv = (raw: unknown) => {
  const r = validateTemplatePayload(raw);
  if (!r.ok) throw new Error(r.errors.join(";"));
  return r.data;
};

describe("validateTemplatePayload: крайові", () => {
  it("undefined / рядок / число -> Некоректні дані", () => {
    for (const v of [undefined, "x", 1]) expect(errs(v)).toEqual(["Некоректні дані"]);
  });
  it("назва лише з пробілів / табів; внутрішні пробіли схлопуються", () => {
    expect(errs({ title: " \t ", sections: [] })[0]).toMatch(/Назва/);
    expect(okv({ title: "a   b", sections: [] }).title).toBe("a b");
  });
  it("опис: не рядок -> помилка; null/undefined -> null; рівно 500 після trim ок", () => {
    expect(errs({ title: "T", description: 5, sections: [] })[0]).toMatch(/Опис/);
    expect(okv({ title: "T", description: null, sections: [] }).description).toBeNull();
    expect(okv({ title: "T", sections: [] }).description).toBeNull();
    expect(okv({ title: "T", description: ` ${"x".repeat(500)} `, sections: [] }).description).toHaveLength(500);
  });
  it("назва розділу: 101 символ / не рядок / відсутня", () => {
    expect(errs({ title: "T", sections: [sec([], "я".repeat(101))] })[0]).toMatch(/Розділ 1/);
    expect(errs({ title: "T", sections: [{ card_ids: [] }] })[0]).toMatch(/Розділ 1: потрібна назва/);
  });
  it("рівно 100 карток у розділі ок, 1000 загалом ок", () => {
    okv({ title: "T", sections: [sec(Array.from({ length: 100 }, (_, i) => uuid(i + 1)))] });
    const ten = Array.from({ length: 10 }, (_, s) => sec(Array.from({ length: 100 }, (_, i) => uuid(s * 100 + i + 1))));
    expect(okv({ title: "T", sections: ten }).sections).toHaveLength(10);
  });
  it("дубль усередині одного розділу і між розділами", () => {
    expect(errs({ title: "T", sections: [sec([uuid(1), uuid(1)])] })[0]).toMatch(/Розділ 1: картка вже є/);
    expect(errs({ title: "T", sections: [sec([uuid(1)]), sec([uuid(2)]), sec([uuid(1)])] })[0]).toMatch(/Розділ 3/);
  });
  it("невалідні card_id: не-рядок, порожній, SQL-ін'єкція, не-uuid", () => {
    for (const bad of [5, "", "x) or 1=1", "1111", null]) {
      expect(errs({ title: "T", sections: [sec([bad as string])] })[0]).toMatch(/некоректна картка/);
    }
  });
  it("кілька помилок накопичуються з номерами розділів", () => {
    const e = errs({ title: "", sections: [sec([], " "), sec(["bad"])] });
    expect(e.length).toBeGreaterThanOrEqual(3);
    expect(e.some((x) => x.startsWith("Розділ 1"))).toBe(true);
    expect(e.some((x) => x.startsWith("Розділ 2"))).toBe(true);
  });
  it("album_id: невалідний uuid, ін'єкція", () => {
    expect(errs({ title: "T", sections: [sec([], "S", "not-uuid")] })[0]).toMatch(/альбом/);
    expect(errs({ title: "T", sections: [sec([], "S", "x'); drop table t;--")] })[0]).toMatch(/альбом/);
  });
  it("порядок розділів і карток зберігається", () => {
    const d = okv({ title: "T", sections: [sec([uuid(3), uuid(1)], "B"), sec([uuid(2)], "A")] });
    expect(d.sections.map((s) => s.title)).toEqual(["B", "A"]);
    expect(d.sections[0].card_ids).toEqual([uuid(3), uuid(1)]);
  });
});
