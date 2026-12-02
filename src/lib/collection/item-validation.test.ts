import { describe, expect, it } from "vitest";
import { itemRawFromFormData, validateCollectionItemInput } from "./item-validation";

const v = (status: string, quantity = "1", note = "") =>
  validateCollectionItemInput({ status, quantity, note });

describe("validateCollectionItemInput", () => {
  it("валідні статуси", () => {
    for (const s of ["have", "shipping", "wishlist"]) expect(v(s).ok, s).toBe(true);
  });
  it("невідомий статус -> помилка status", () => {
    for (const s of ["", "HAVE", "owned", "sold"]) {
      const r = v(s);
      expect(!r.ok && r.errors.status, s).toBeTruthy();
    }
  });
  it("wishlist: кількість завжди 1 і не валідується", () => {
    for (const q of ["5", "", "abc", "0", "100"]) {
      const r = v("wishlist", q);
      expect(r.ok && r.data.quantity, q).toBe(1);
    }
  });
  it("have/shipping: кількість 1..99", () => {
    for (const q of ["0", "100", "1.5", "abc", "", "-1", "007"]) {
      for (const s of ["have", "shipping"]) {
        const r = v(s, q);
        expect(!r.ok && r.errors.quantity, `${s} ${q}`).toBeTruthy();
      }
    }
    expect(v("have", "99").ok).toBe(true);
    const r = v("shipping", " 3 ");
    expect(r.ok && r.data.quantity).toBe(3);
  });
  it("нотатка: пробіли -> null, 501 -> помилка, CRLF -> LF", () => {
    const empty = v("have", "1", "  ");
    expect(empty.ok && empty.data.note).toBeNull();
    expect(v("have", "1", "a".repeat(500)).ok).toBe(true);
    const long = v("have", "1", "a".repeat(501));
    expect(!long.ok && long.errors.note).toBeTruthy();
    const crlf = v("have", "1", "a\r\nb");
    expect(crlf.ok && crlf.data.note).toBe("a\nb");
  });
  it("itemRawFromFormData: ім'я поля статусу", () => {
    const fd = new FormData();
    fd.set("addStatus", "shipping");
    fd.set("status", "have");
    fd.set("quantity", "2");
    expect(itemRawFromFormData(fd, "addStatus")).toEqual({ status: "shipping", quantity: "2", note: "" });
    expect(itemRawFromFormData(fd).status).toBe("have");
  });
});
