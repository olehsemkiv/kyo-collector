import { describe, expect, it } from "vitest";
import { isValidUsername, normalizeUsername, validateProfileInput } from "./validation";

describe("normalizeUsername", () => {
  it("trim + lowercase", () => expect(normalizeUsername("  AbC_1 ")).toBe("abc_1"));
});

describe("validateProfileInput", () => {
  const ok = (username: string, displayName = "Оля") =>
    validateProfileInput({ username, displayName });

  it("валідний ввід нормалізується", () => {
    expect(ok("  Kyo_01 ", "  Оля  ")).toEqual({
      ok: true,
      data: { username: "kyo_01", displayName: "Оля" },
    });
  });
  it("відхиляє занадто короткий і довгий username", () => {
    expect(ok("ab").ok).toBe(false);
    expect(ok("a".repeat(21)).ok).toBe(false);
    expect(ok("a".repeat(20)).ok).toBe(true);
  });
  it("відхиляє кирилицю, пробіли, дефіс", () => {
    expect(ok("оля_оля").ok).toBe(false);
    expect(ok("ab c").ok).toBe(false);
    expect(ok("ab-c").ok).toBe(false);
  });
  it("display name: порожнє й задовге", () => {
    const empty = ok("abc", "   ");
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.errors.displayName).toBeDefined();
    expect(ok("abc", "x".repeat(51)).ok).toBe(false);
    expect(ok("abc", "x".repeat(50)).ok).toBe(true);
  });
});

describe("validateProfileInput: межі та крайні випадки", () => {
  const v = (username: string, displayName = "Оля") =>
    validateProfileInput({ username, displayName });

  it("межі довжини username: 2/3/20/21", () => {
    expect(v("ab").ok).toBe(false);
    expect(v("abc").ok).toBe(true);
    expect(v("a".repeat(20)).ok).toBe(true);
    expect(v("a".repeat(21)).ok).toBe(false);
  });
  it("порожній username", () => {
    const r = v("   ");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.username).toBeDefined();
  });
  it("довжина рахується після trim", () => {
    expect(v("  ab  ").ok).toBe(false);
    expect(v("  abc  ").ok).toBe(true);
    expect(v(" " + "a".repeat(20) + " ").ok).toBe(true);
  });
  it("дозволяє цифри й підкреслення, в т.ч. лише їх", () => {
    expect(v("___").ok).toBe(true);
    expect(v("123").ok).toBe(true);
    expect(v("a_1").ok).toBe(true);
  });
  it("відхиляє крапку, @, емодзі, внутрішні табуляцію/перенос рядка", () => {
    for (const bad of ["a.b", "a@b", "ab😀", "a\tb", "abc\ndef", "ab c"]) {
      expect(v(bad).ok).toBe(false);
    }
  });
  it("кінцевий перенос рядка обрізається trim, а не проходить через $", () => {
    const r = v("abc\n");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.username).toBe("abc");
  });
  it("помилки збираються обидві одночасно", () => {
    const r = v("a", "");
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.username).toBeDefined();
      expect(r.errors.displayName).toBeDefined();
    }
  });
  it("помилка лише в одному полі не зачіпає інше", () => {
    const r = v("abc", "");
    if (!r.ok) expect(r.errors.username).toBeUndefined();
    const r2 = v("a", "Оля");
    if (!r2.ok) expect(r2.errors.displayName).toBeUndefined();
  });
  it("display name: межі 1/50/51 і trim", () => {
    expect(v("abc", "x").ok).toBe(true);
    expect(v("abc", " " + "x".repeat(50) + " ").ok).toBe(true);
    expect(v("abc", "x".repeat(51)).ok).toBe(false);
  });
  it("display name зберігає внутрішні пробіли та кирилицю", () => {
    const r = v("abc", "  Оля  Коваль ");
    expect(r.ok && r.data.displayName).toBe("Оля  Коваль");
  });
  it("normalizeUsername не змінює вже нормалізоване", () => {
    expect(normalizeUsername("abc_1")).toBe("abc_1");
  });
});

describe("isValidUsername", () => {
  it("приймає валідні", () => expect(isValidUsername("ann_1")).toBe(true));
  it("відхиляє невалідні", () => {
    for (const u of ["An", "ann-1", "a".repeat(21), "../x", "", "A!"]) {
      expect(isValidUsername(u)).toBe(false);
    }
  });
});

describe("isValidUsername (межі)", () => {
  it("довжина 2/3/20/21", () => {
    expect(isValidUsername("ab")).toBe(false);
    expect(isValidUsername("abc")).toBe(true);
    expect(isValidUsername("a".repeat(20))).toBe(true);
    expect(isValidUsername("a".repeat(21))).toBe(false);
  });
  it("символи: цифри, _, регістр, пробіли, юнікод, перенос рядка", () => {
    expect(isValidUsername("___")).toBe(true);
    expect(isValidUsername("123")).toBe(true);
    expect(isValidUsername("ABC")).toBe(false);
    expect(isValidUsername(" abc")).toBe(false);
    expect(isValidUsername("abc\n")).toBe(false);
    expect(isValidUsername("абв")).toBe(false);
    expect(isValidUsername("a.b")).toBe(false);
  });
});
