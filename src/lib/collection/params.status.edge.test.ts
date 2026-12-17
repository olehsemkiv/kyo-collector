import { describe, expect, it } from "vitest";
import {
  buildCollectionHref,
  filtersFromFormData,
  hasActiveFilters,
  parseCollectionParams,
  resetFilters,
  sanitizeCollectionFilters,
} from "./params";

const G = "11111111-1111-4111-8111-111111111111";
const M = "22222222-2222-4222-8222-222222222222";
const T = "44444444-4444-4444-8444-444444444444";
const base = parseCollectionParams({});

describe("params: статус-таб, edge", () => {
  it("невідомий статус у URL -> owned (регістр, пробіли, масиви, ін'єкції, дуже довге)", () => {
    for (const bad of ["unknown", "HAVE", " have", "have ", "owned", "all", "have,shipping", "have)", "have&x=1", "'; drop", "%00", "x".repeat(10000)]) {
      expect(parseCollectionParams({ status: bad }).status, bad).toBe("owned");
    }
    expect(parseCollectionParams({ status: [] }).status).toBe("owned");
    expect(parseCollectionParams({ status: ["bad", "have"] }).status).toBe("owned"); // береться перше значення
  });
  it("прототипні ключі не приймаються як статус", () => {
    for (const bad of ["__proto__", "constructor", "toString", "hasOwnProperty"]) {
      expect(parseCollectionParams({ status: bad }).status, bad).toBe("owned");
    }
  });
  it("таб + фільтри: round-trip зберігає і таб, і фільтри", () => {
    const f = parseCollectionParams({ status: "shipping", group: G, member: M, tag: T, q: "ver a", dup: "1", sort: "old", page: "3" });
    expect(f).toMatchObject({ status: "shipping", groupIds: [G], memberIds: [M], tagIds: [T], q: "ver a", dup: true, sort: "old", page: 3 });
    const href = buildCollectionHref("/cards", f);
    const qs = Object.fromEntries(new URL(href, "http://x").searchParams);
    expect(parseCollectionParams(qs)).toEqual(f);
  });
  it("зміна фільтра при активному табі не скидає таб; зміна табу скидає сторінку, але зберігає фільтри", () => {
    const f = parseCollectionParams({ status: "wishlist", group: G, page: "4" });
    const q = buildCollectionHref("/cards", f, { q: "abc" });
    expect(q).toContain("status=wishlist");
    expect(q).not.toContain("page=");
    const t = buildCollectionHref("/cards", f, { status: "shipping" });
    expect(t).toContain("status=shipping");
    expect(t).toContain(`group=${G}`);
    expect(t).not.toContain("page=");
  });
  it("повернення на owned прибирає status з URL, але лишає фільтри", () => {
    const f = parseCollectionParams({ status: "wishlist", group: G });
    expect(buildCollectionHref("/cards", f, { status: "owned" })).toBe(`/cards?group=${G}`);
  });
  it("зміна лише page не змінює таб", () => {
    const f = parseCollectionParams({ status: "shipping" });
    expect(buildCollectionHref("/cards", f, { page: 2 })).toBe("/cards?status=shipping&page=2");
  });
  it("resetFilters зберігає таб і скидає решту (включно з sort/page)", () => {
    for (const status of ["owned", "shipping", "wishlist"] as const) {
      const f = parseCollectionParams({ status, group: G, member: M, tag: T, q: "x", dup: "1", sort: "qty", page: "5" });
      const r = resetFilters(f);
      expect(r).toEqual({ ...base, status });
      expect(hasActiveFilters(r)).toBe(false);
    }
  });
  it("resetFilters не мутує вхід", () => {
    const f = parseCollectionParams({ status: "wishlist", group: G });
    const copy = structuredClone(f);
    resetFilters(f);
    expect(f).toEqual(copy);
  });
  it("hasActiveFilters ігнорує таб, але бачить інші фільтри разом із табом", () => {
    expect(hasActiveFilters(parseCollectionParams({ status: "wishlist" }))).toBe(false);
    expect(hasActiveFilters(parseCollectionParams({ status: "wishlist", q: "a" }))).toBe(true);
    expect(hasActiveFilters(parseCollectionParams({ status: "shipping", dup: "1" }))).toBe(true);
  });
  it("filtersFromFormData: таб із hidden-поля зберігається, page = 1; без поля -> owned; сміття -> owned", () => {
    const fd = new FormData();
    fd.set("status", "shipping");
    fd.set("group", G);
    expect(filtersFromFormData(fd)).toMatchObject({ status: "shipping", groupIds: [G], page: 1 });
    expect(filtersFromFormData(new FormData()).status).toBe("owned");
    const bad = new FormData();
    bad.set("status", "have,wishlist");
    expect(filtersFromFormData(bad).status).toBe("owned");
    const file = new FormData();
    file.set("status", new File(["x"], "x"));
    expect(filtersFromFormData(file).status).toBe("owned");
  });
  it("sanitizeCollectionFilters не чіпає status", () => {
    const f = parseCollectionParams({ status: "wishlist", group: G });
    const r = sanitizeCollectionFilters(f, { groupIds: new Set(), members: [], albums: [], tagIds: new Set() });
    expect(r.status).toBe("wishlist");
    expect(r.groupIds).toEqual([]);
  });
});
