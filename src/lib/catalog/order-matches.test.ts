import { describe, expect, it } from "vitest";
import { orderCatalogMatches, SIMILAR_THRESHOLD } from "./similar";

const c = (caption: string, created_at = "2026-01-01T00:00:00Z") => ({ caption, created_at });
const names = (xs: { caption: string }[]) => xs.map((x) => x.caption);

describe("orderCatalogMatches", () => {
  it("точний збіг першим у likely", () => {
    const r = orderCatalogMatches([c("Other"), c("Ver. A")], "ver a");
    expect(names(r.likely)).toEqual(["Ver. A"]);
    expect(names(r.rest)).toEqual(["Other"]);
  });

  it("«містить» (0.7) потрапляє в likely після точного", () => {
    const r = orderCatalogMatches([c("POB Soundwave"), c("Soundwave"), c("Zzz")], "Soundwave");
    expect(names(r.likely)).toEqual(["Soundwave", "POB Soundwave"]);
    expect(names(r.rest)).toEqual(["Zzz"]);
  });

  it("«Ver A» проти «Ver B» (0.2) лишається в rest", () => {
    expect(SIMILAR_THRESHOLD).toBeGreaterThan(0.2);
    const r = orderCatalogMatches([c("Ver B")], "Ver A");
    expect(r.likely).toEqual([]);
    expect(names(r.rest)).toEqual(["Ver B"]);
  });

  it("порожня назва: likely порожній, rest за датою (нові першими)", () => {
    const r = orderCatalogMatches([c("old", "2026-01-01T00:00:00Z"), c("new", "2026-03-01T00:00:00Z")], "  . ");
    expect(r.likely).toEqual([]);
    expect(names(r.rest)).toEqual(["new", "old"]);
  });

  it("без обрізання: 20 рядків -> 20", () => {
    const many = Array.from({ length: 20 }, (_, i) => c(`c${i}`, `2026-01-${String(i + 1).padStart(2, "0")}T00:00:00Z`));
    for (const cap of ["", "c1", "zzz"]) {
      const r = orderCatalogMatches(many, cap);
      expect(r.likely.length + r.rest.length).toBe(20);
    }
  });

  it("точні: нові першими; схожі: вища схожість раніше за новішу дату", () => {
    const r = orderCatalogMatches(
      [
        c("A", "2026-01-01T00:00:00Z"),
        c("a", "2026-03-01T00:00:00Z"),
        c("a x", "2026-12-01T00:00:00Z"), // містить (0.7)
        c("a b c d e f", "2026-11-01T00:00:00Z"), // містить (0.7), старіша
      ],
      "a",
    );
    expect(r.likely.map((x) => `${x.caption}@${x.created_at.slice(0, 7)}`)).toEqual([
      "a@2026-03",
      "A@2026-01",
      "a x@2026-12",
      "a b c d e f@2026-11",
    ]);
  });

  it("порядок стабільний (однакові ключі зберігають вхідний)", () => {
    const items = ["q1", "q2", "q3"].map((n) => c(n));
    expect(names(orderCatalogMatches(items, "zzz").rest)).toEqual(["q1", "q2", "q3"]);
    expect(names(orderCatalogMatches(items, "").rest)).toEqual(["q1", "q2", "q3"]);
  });

  it("не мутує вхід і зберігає додаткові поля", () => {
    const items = [{ ...c("b", "2026-01-01T00:00:00Z"), id: "1" }, { ...c("a", "2026-02-01T00:00:00Z"), id: "2" }];
    const copy = [...items];
    const r = orderCatalogMatches(items, "");
    expect(items).toEqual(copy);
    expect(r.rest[0].id).toBe("2");
  });

  it("порожній список", () => {
    expect(orderCatalogMatches([], "x")).toEqual({ likely: [], rest: [] });
  });
});
