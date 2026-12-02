import { describe, expect, it } from "vitest";
import {
  COLLECTION_STATUSES,
  COUNTED_STATUSES,
  OWNED_STATUSES,
  STATUS_LABELS,
  STATUS_TABS,
  isCollectionStatus,
  statusFilterValues,
  type StatusFilter,
} from "./status";

describe("status: edge", () => {
  it("COUNTED_STATUSES: лише have (рішення користувача), без shipping і wishlist", () => {
    expect(COUNTED_STATUSES).toEqual(["have"]);
    expect(COUNTED_STATUSES).not.toContain("shipping");
    expect(COUNTED_STATUSES).not.toContain("wishlist");
  });
  it("COUNTED_STATUSES ⊂ OWNED_STATUSES ⊂ COLLECTION_STATUSES", () => {
    for (const s of COUNTED_STATUSES) expect(OWNED_STATUSES).toContain(s);
    for (const s of OWNED_STATUSES) expect(COLLECTION_STATUSES).toContain(s);
    expect(OWNED_STATUSES).not.toContain("wishlist");
  });
  it("isCollectionStatus: прототипні ключі, об'єкти, регістр, пробіли", () => {
    for (const bad of ["toString", "__proto__", "constructor", "have ", "Have", "wish list", {}, ["have"], NaN, true]) {
      expect(isCollectionStatus(bad), String(bad)).toBe(false);
    }
  });
  it("statusFilterValues повертає копію (мутація не псує OWNED_STATUSES)", () => {
    const a = statusFilterValues("owned");
    a.push("wishlist");
    expect(statusFilterValues("owned")).toEqual(["have", "shipping"]);
    expect([...OWNED_STATUSES]).toEqual(["have", "shipping"]);
  });
  it("кожен таб дає непорожній набір статусів, owned перший, значення унікальні", () => {
    expect(STATUS_TABS[0].value).toBe("owned");
    const values = STATUS_TABS.map((t) => t.value);
    expect(new Set(values).size).toBe(values.length);
    for (const t of STATUS_TABS) {
      expect(statusFilterValues(t.value as StatusFilter).length).toBeGreaterThan(0);
      expect(t.label).toBeTruthy();
    }
  });
  it("мітки відповідають інтерфейсу", () => {
    expect(STATUS_LABELS).toEqual({ have: "В наявності", shipping: "В дорозі", wishlist: "Wishlist" });
  });
});
