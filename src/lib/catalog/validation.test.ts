import { describe, expect, it } from "vitest";
import {
  isUuid,
  normalizeName,
  validateAlbumInput,
  validateGroupKind,
  validateGroupName,
  validateMemberName,
  validateTagName,
} from "./validation";

describe("normalizeName", () => {
  it("тримає й схлопує пробіли", () => {
    expect(normalizeName("  Red   Velvet ")).toBe("Red Velvet");
  });
});

describe("validate*Name", () => {
  it("група: порожньо та пробіли — помилка", () => {
    expect(validateGroupName("").ok).toBe(false);
    expect(validateGroupName("   ").ok).toBe(false);
  });
  it("група: 50 ок, 51 помилка", () => {
    expect(validateGroupName("a".repeat(50)).ok).toBe(true);
    expect(validateGroupName("a".repeat(51)).ok).toBe(false);
  });
  it("кирилиця й емодзі дозволені", () => {
    expect(validateGroupName("Ґрупа 🎀").ok).toBe(true);
  });
  it("повертає нормалізоване ім'я", () => {
    expect(validateGroupName("  a   b ")).toEqual({ ok: true, data: "a b" });
  });
  it("учасниця: 1-50", () => {
    expect(validateMemberName("").ok).toBe(false);
    expect(validateMemberName("a".repeat(50)).ok).toBe(true);
    expect(validateMemberName("a".repeat(51)).ok).toBe(false);
  });
  it("тег: 30 ок, 31 помилка", () => {
    expect(validateTagName("a".repeat(30)).ok).toBe(true);
    expect(validateTagName("a".repeat(31)).ok).toBe(false);
  });
});

describe("validateAlbumInput", () => {
  it("порожня назва — помилка", () => {
    const r = validateAlbumInput({ title: " ", year: "" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.title).toBeDefined();
  });
  it("100 ок, 101 помилка", () => {
    expect(validateAlbumInput({ title: "a".repeat(100), year: "" }).ok).toBe(true);
    expect(validateAlbumInput({ title: "a".repeat(101), year: "" }).ok).toBe(false);
  });
  it("рік: порожній → null, 2023 → 2023", () => {
    expect(validateAlbumInput({ title: "X", year: "" })).toEqual({
      ok: true,
      data: { title: "X", year: null, releaseDate: null },
    });
    expect(validateAlbumInput({ title: "X", year: "2023" })).toEqual({
      ok: true,
      data: { title: "X", year: 2023, releaseDate: null },
    });
  });
  it.each(["1989", "2101", "20.5", "abc"])("рік %s — помилка", (year) => {
    const r = validateAlbumInput({ title: "X", year });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.year).toBeDefined();
  });
});

describe("isUuid", () => {
  it("валідний true", () => {
    expect(isUuid("3f2b8c1e-9a4d-4e57-8b1a-2c6d7e8f9a0b")).toBe(true);
  });
  it("невалідні false", () => {
    expect(isUuid("abc")).toBe(false);
    expect(isUuid("")).toBe(false);
    expect(isUuid("3f2b8c1e-9a4d-4e57-8b1a-2c6d7e8f9a0b-x")).toBe(false);
  });
});

describe("validate*Name: крайні випадки", () => {
  const validators = [
    ["група", validateGroupName, 50],
    ["учасниця", validateMemberName, 50],
    ["тег", validateTagName, 30],
  ] as const;

  describe.each(validators)("%s", (_label, validate, max) => {
    it("лише пробіли/таби/переноси/NBSP — помилка з errors.name", () => {
      for (const v of [" ", "     ", "\t", "\n", " \t\n ", " ", "   "]) {
        const r = validate(v);
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.errors.name).toBeTruthy();
      }
    });
    it("межа в code points: кирилиця max ок, max+1 помилка", () => {
      expect(validate("Я".repeat(max)).ok).toBe(true);
      expect(validate("Я".repeat(max + 1)).ok).toBe(false);
    });
    it("емодзі (2 UTF-16 одиниці) рахуються як 1 символ", () => {
      expect(validate("🎀".repeat(max)).ok).toBe(true);
      expect(validate("🎀".repeat(max + 1)).ok).toBe(false);
    });
    it("складений емодзі/суррогати не ламаються", () => {
      expect(validate("a".repeat(max - 1) + "🎀").ok).toBe(true);
      expect(validate("a".repeat(max) + "🎀").ok).toBe(false);
    });
    it("межа рахується після нормалізації пробілів", () => {
      expect(validate("  " + "a".repeat(max) + "  ").ok).toBe(true);
      expect(validate("a" + " ".repeat(10) + "a").ok).toBe(true);
      const r = validate("a" + " ".repeat(10) + "a");
      if (r.ok) expect(r.data).toBe("a a");
    });
    it("внутрішні таби/переноси стають одним пробілом", () => {
      const r = validate("a\t\n b");
      expect(r).toEqual({ ok: true, data: "a b" });
    });
    it("не мутує регістр", () => {
      expect(validate("  aEsPa ")).toEqual({ ok: true, data: "aEsPa" });
    });
  });
});

describe("validateAlbumInput: рік і назва (крайні випадки)", () => {
  const ok = (year: string) => validateAlbumInput({ title: "X", year });

  it.each([
    ["1990", 1990],
    ["2100", 2100],
    ["2024", 2024],
    [" 2024 ", 2024],
    ["\t2024\n", 2024],
  ])("рік %j → %d", (year, expected) => {
    expect(ok(year)).toEqual({ ok: true, data: { title: "X", year: expected, releaseDate: null } });
  });

  it.each(["", " ", "   ", "\t"])("порожній/пробільний рік %j → null", (year) => {
    expect(ok(year)).toEqual({ ok: true, data: { title: "X", year: null, releaseDate: null } });
  });

  it.each([
    "1989", "2101", "0", "0000", "-1990", "-0", "+2024", "2024abc", "abc2024",
    "20 24", "2024.0", "2024.", "1e3", "2e3", "0x7E8", "NaN", "Infinity",
    "02024", "99999", "２０２４", "٢٠٢٤", "2,024",
  ])("рік %j — помилка в errors.year, без errors.title", (year) => {
    const r = ok(year);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.year).toBeTruthy();
      expect(r.errors.title).toBeUndefined();
    }
  });

  it("обидві помилки одночасно", () => {
    const r = validateAlbumInput({ title: "  ", year: "1980" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.title).toBeTruthy();
      expect(r.errors.year).toBeTruthy();
    }
  });

  it("назва: 100 code points кирилиці/емодзі ок, 101 помилка", () => {
    for (const ch of ["Я", "🎀"]) {
      expect(validateAlbumInput({ title: ch.repeat(100), year: "" }).ok).toBe(true);
      expect(validateAlbumInput({ title: ch.repeat(101), year: "" }).ok).toBe(false);
    }
  });

  it("назва нормалізується (trim + схлопування)", () => {
    expect(validateAlbumInput({ title: "  My   World ", year: "2011" })).toEqual({
      ok: true,
      data: { title: "My World", year: 2011, releaseDate: null },
    });
  });

  it("лише пробіли в назві при коректному році — помилка тільки title", () => {
    const r = validateAlbumInput({ title: "  ", year: "2023" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.title).toBeTruthy();
      expect(r.errors.year).toBeUndefined();
    }
  });
});

describe("isUuid: крайні випадки", () => {
  it("верхній регістр і нульовий uuid допустимі", () => {
    expect(isUuid("3F2B8C1E-9A4D-4E57-8B1A-2C6D7E8F9A0B")).toBe(true);
    expect(isUuid("00000000-0000-0000-0000-000000000000")).toBe(true);
  });
  it.each([
    " 3f2b8c1e-9a4d-4e57-8b1a-2c6d7e8f9a0b",
    "3f2b8c1e-9a4d-4e57-8b1a-2c6d7e8f9a0b ",
    "3f2b8c1e-9a4d-4e57-8b1a-2c6d7e8f9a0b\n",
    "x3f2b8c1e-9a4d-4e57-8b1a-2c6d7e8f9a0b",
    "3f2b8c1e9a4d4e578b1a2c6d7e8f9a0b",
    "3f2b8c1e-9a4d-4e57-8b1a-2c6d7e8f9a0",
    "3f2b8c1e-9a4d-4e57-8b1a-2c6d7e8f9a0bc",
    "3g2b8c1e-9a4d-4e57-8b1a-2c6d7e8f9a0b",
    "{3f2b8c1e-9a4d-4e57-8b1a-2c6d7e8f9a0b}",
    "' or 1=1 --",
  ])("%j → false", (v) => {
    expect(isUuid(v)).toBe(false);
  });
});

describe("validateAlbumInput: дата релізу", () => {
  const v = (year: string, releaseDate: string) =>
    validateAlbumInput({ title: "X", year, releaseDate });
  it("порожні рік і дата -> null", () => {
    expect(v("", "")).toEqual({ ok: true, data: { title: "X", year: null, releaseDate: null } });
  });
  it("рік береться з дати", () => {
    expect(v("", "2022-03-12")).toEqual({
      ok: true,
      data: { title: "X", year: 2022, releaseDate: "2022-03-12" },
    });
  });
  it("збіг року й дати", () => {
    expect(v("2022", "2022-03-12").ok).toBe(true);
  });
  it("розбіжність року й дати", () => {
    const r = v("2021", "2022-03-12");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.releaseDate).toBe("Рік не збігається з датою");
  });
  it.each(["2022-02-30", "2022-13-01", "22-03-12", "1989-12-31", "2101-01-01", "abc", "2023-02-29"])(
    "некоректна дата %s",
    (d) => {
      expect(v("", d).ok).toBe(false);
    },
  );
  it("високосний рік", () => {
    expect(v("", "2024-02-29").ok).toBe(true);
  });
});

describe("validateGroupKind", () => {
  it("значення", () => {
    expect(validateGroupKind("")).toEqual({ ok: true, data: "group" });
    expect(validateGroupKind("group")).toEqual({ ok: true, data: "group" });
    expect(validateGroupKind("solo")).toEqual({ ok: true, data: "solo" });
    expect(validateGroupKind("SOLO").ok).toBe(false);
    expect(validateGroupKind("band").ok).toBe(false);
  });
});
