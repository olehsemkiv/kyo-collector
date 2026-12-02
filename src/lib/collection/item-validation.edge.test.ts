import { describe, expect, it } from "vitest";
import { itemRawFromFormData, validateCollectionItemInput } from "./item-validation";

const v = (status: string, quantity = "1", note = "") =>
  validateCollectionItemInput({ status, quantity, note });

describe("validateCollectionItemInput: edge", () => {
  it("кількість: межі 1 і 99 ok, 0 і 100 — помилка", () => {
    expect(v("have", "1").ok).toBe(true);
    expect(v("have", "99").ok).toBe(true);
    for (const q of ["0", "00", "100", "999"]) {
      const r = v("have", q);
      expect(!r.ok && r.errors.quantity, q).toBeTruthy();
    }
  });
  it("кількість: дробова, рядок, експонента, знак, кома, повна ширина, порожня — помилка", () => {
    for (const q of ["1.5", "1,5", "2.0", "abc", "1e1", "+5", "-1", " ", "", "５", "٣", "5x", "0x10", "NaN", "Infinity"]) {
      for (const s of ["have", "shipping"]) {
        const r = v(s, q);
        expect(!r.ok && r.errors.quantity, `${s} "${q}"`).toBeTruthy();
      }
    }
  });
  it("кількість: ведучий нуль до двох цифр нормалізується (05 -> 5), три цифри — помилка", () => {
    const r = v("have", "05");
    expect(r.ok && r.data.quantity).toBe(5);
    expect(v("have", "001").ok).toBe(false);
  });
  it("wishlist: кількість 1 навіть для сміття, нотатка все одно перевіряється", () => {
    const r = v("wishlist", "1.5", "x");
    expect(r.ok && r.data.quantity).toBe(1);
    const bad = v("wishlist", "999", "a".repeat(501));
    expect(!bad.ok && bad.errors.note).toBeTruthy();
    expect(!bad.ok && bad.errors.quantity).toBeUndefined();
  });
  it("невідомий статус: помилка лише status, якщо кількість коректна", () => {
    const r = v("sold", "2");
    expect(!r.ok && Object.keys(r.errors)).toEqual(["status"]);
  });
  it("статус із пробілами/регістром не приймається (без trim)", () => {
    for (const s of [" have", "have ", "Have", "SHIPPING"]) expect(v(s).ok, s).toBe(false);
  });
  it("нотатка: 500 ok, 501 помилка, межа після trim", () => {
    expect(v("have", "1", "a".repeat(500)).ok).toBe(true);
    expect(v("have", "1", `  ${"a".repeat(500)}  `).ok).toBe(true);
    const r = v("have", "1", "a".repeat(501));
    expect(!r.ok && r.errors.note).toBeTruthy();
    const way = v("have", "1", "a".repeat(5000));
    expect(!way.ok && way.errors.note).toBeTruthy();
  });
  it("нотатка: рахуються символи (code points), не UTF-16 одиниці — узгоджено з char_length у БД", () => {
    expect(v("have", "1", "😀".repeat(500)).ok).toBe(true);
    expect(v("have", "1", "😀".repeat(501)).ok).toBe(false);
  });
  it("нотатка: лише пробіли/переноси/CRLF -> null; внутрішні переноси зберігаються", () => {
    for (const n of ["", " ", "\n", "\r\n\r\n", " \t \r\n "]) {
      const r = v("have", "1", n);
      expect(r.ok && r.data.note, JSON.stringify(n)).toBeNull();
    }
    const r = v("have", "1", "a\r\n\r\nb\rc");
    expect(r.ok && r.data.note).toBe("a\n\nb\nc");
  });
  it("кілька помилок одночасно", () => {
    const r = v("x", "0", "a".repeat(501));
    expect(!r.ok && Object.keys(r.errors).sort()).toEqual(["note", "quantity", "status"]);
  });
  it("itemRawFromFormData: відсутні поля -> порожні рядки, CRLF -> LF", () => {
    const fd = new FormData();
    fd.set("note", "a\r\nb");
    expect(itemRawFromFormData(fd)).toEqual({ status: "", quantity: "", note: "a\nb" });
  });
  it("itemRawFromFormData: File замість рядка не падає", () => {
    const fd = new FormData();
    fd.set("quantity", new File(["x"], "x.txt"));
    expect(() => itemRawFromFormData(fd)).not.toThrow();
    const r = validateCollectionItemInput(itemRawFromFormData(fd));
    expect(r.ok).toBe(false);
  });
});
