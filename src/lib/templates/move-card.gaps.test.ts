import { describe, expect, it } from "vitest";
import { addCards, addSection, emptyState, moveCardTo, type EditorState, type PickedCard } from "./editor-state";

const card = (id: string): PickedCard => ({ id, caption: id, image_path: "p", member_ids: [], member_names: null });
const base = (): EditorState => {
  let s = emptyState();
  for (const k of ["a", "b", "c"]) s = addSection(s, k, k.toUpperCase());
  return s;
};
const ids = (s: EditorState, k: string) => s.sections.find((x) => x.key === k)!.cards.map((c) => c.id);
const withCards = (k: string, n: number, p = k) =>
  addCards(base(), k, Array.from({ length: n }, (_, i) => card(`${p}${i}`))).state;

describe("moveCardTo: прогалини", () => {
  it("незмінність входу: стан і масиви не мутуються (між розділами й у межах)", () => {
    const s = withCards("a", 3);
    const snap = JSON.stringify(s);
    const aCards = s.sections[0].cards;
    const bCards = s.sections[1].cards;
    moveCardTo(s, "a1", "b", 0);
    moveCardTo(s, "a0", "a", 2);
    expect(JSON.stringify(s)).toBe(snap);
    expect(s.sections[0].cards).toBe(aCards);
    expect(s.sections[1].cards).toBe(bCards);
  });
  it("структурне спільне використання: незачеплений розділ — той самий об'єкт", () => {
    const s = withCards("a", 2);
    const m = moveCardTo(s, "a0", "b", 0);
    expect(m.sections[2]).toBe(s.sections[2]);
    expect(m).not.toBe(s);
  });
  it("порядок розділів і метадані не змінюються", () => {
    const s = { ...withCards("a", 2), title: "T", description: "D" };
    const m = moveCardTo(s, "a0", "c", 0);
    expect(m.sections.map((x) => x.key)).toEqual(["a", "b", "c"]);
    expect(m.title).toBe("T");
    expect(m.description).toBe("D");
  });
  it("між розділами: на початок, у середину, в кінець непорожнього", () => {
    let s = withCards("a", 1);
    s = addCards(s, "b", [card("b0"), card("b1")]).state;
    expect(ids(moveCardTo(s, "a0", "b", 0), "b")).toEqual(["a0", "b0", "b1"]);
    expect(ids(moveCardTo(s, "a0", "b", 1), "b")).toEqual(["b0", "a0", "b1"]);
    expect(ids(moveCardTo(s, "a0", "b", 2), "b")).toEqual(["b0", "b1", "a0"]);
    expect(ids(moveCardTo(s, "a0", "b", 2), "a")).toEqual([]);
  });
  it("переміщення останньої картки робить джерело порожнім, розділ лишається", () => {
    const m = moveCardTo(withCards("a", 1), "a0", "c", 0);
    expect(m.sections).toHaveLength(3);
    expect(ids(m, "a")).toEqual([]);
    expect(ids(m, "c")).toEqual(["a0"]);
  });
  it("той самий розділ: на власний індекс -> той самий об'єкт стану (усі позиції)", () => {
    const s = withCards("a", 4);
    for (let i = 0; i < 4; i++) expect(moveCardTo(s, `a${i}`, "a", i)).toBe(s);
  });
  it("той самий розділ: індекс поза межами -> кінець / початок; остання на великий індекс = no-op", () => {
    const s = withCards("a", 3);
    expect(ids(moveCardTo(s, "a0", "a", 999), "a")).toEqual(["a1", "a2", "a0"]);
    expect(ids(moveCardTo(s, "a2", "a", -999), "a")).toEqual(["a2", "a0", "a1"]);
    expect(moveCardTo(s, "a2", "a", 999)).toBe(s);
    expect(moveCardTo(s, "a0", "a", -1)).toBe(s);
  });
  it("дробовий індекс обрізається (trunc), NaN -> кінець", () => {
    const s = withCards("a", 3);
    expect(ids(moveCardTo(s, "a2", "a", 0.9), "a")).toEqual(["a2", "a0", "a1"]);
    expect(ids(moveCardTo(s, "a0", "a", Number.NaN), "a")).toEqual(["a1", "a2", "a0"]);
  });
  it("повний розділ (100): інша картка не входить, але внутрішня перестановка працює", () => {
    let s = withCards("b", 100);
    s = addCards(s, "a", [card("x")]).state;
    expect(moveCardTo(s, "x", "b", 50)).toBe(s);
    const m = moveCardTo(s, "b99", "b", 0);
    expect(ids(m, "b")).toHaveLength(100);
    expect(ids(m, "b")[0]).toBe("b99");
  });
  it("99 -> 100: останній слот приймає, наступний ні", () => {
    let s = withCards("b", 99);
    s = addCards(s, "a", [card("x"), card("y")]).state;
    const m = moveCardTo(s, "x", "b", 99);
    expect(ids(m, "b")).toHaveLength(100);
    expect(moveCardTo(m, "y", "b", 0)).toBe(m);
  });
  it("з повного розділу можна вийти в неповний", () => {
    const s = withCards("b", 100);
    const m = moveCardTo(s, "b0", "a", 0);
    expect(ids(m, "b")).toHaveLength(99);
    expect(ids(m, "a")).toEqual(["b0"]);
  });
  it("порожній id / порожній key -> без змін", () => {
    const s = withCards("a", 1);
    expect(moveCardTo(s, "", "b", 0)).toBe(s);
    expect(moveCardTo(s, "a0", "", 0)).toBe(s);
  });
  it("порожній редактор -> без змін", () => {
    const s = emptyState();
    expect(moveCardTo(s, "x", "a", 0)).toBe(s);
  });
  it("сума карток зберігається, дублікатів немає", () => {
    let s = withCards("a", 5);
    s = moveCardTo(s, "a1", "b", 0);
    s = moveCardTo(s, "a3", "c", 0);
    s = moveCardTo(s, "a1", "c", 0);
    const all = s.sections.flatMap((x) => x.cards.map((c) => c.id));
    expect(all.sort()).toEqual(["a0", "a1", "a2", "a3", "a4"]);
  });
  it("Infinity -> «в кінець», -Infinity -> «на початок»", () => {
    const s = withCards("a", 3);
    expect(ids(moveCardTo(s, "a0", "a", Infinity), "a")).toEqual(["a1", "a2", "a0"]);
    expect(ids(moveCardTo(s, "a2", "a", -Infinity), "a")).toEqual(["a2", "a0", "a1"]);
  });
});
