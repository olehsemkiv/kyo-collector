import { describe, expect, it } from "vitest";
import { nextMenuIndex } from "./action-menu-logic";

describe("nextMenuIndex", () => {
  it("ArrowDown ходить по колу", () => {
    expect(nextMenuIndex("ArrowDown", 0, 3)).toBe(1);
    expect(nextMenuIndex("ArrowDown", 2, 3)).toBe(0);
  });
  it("ArrowUp ходить по колу", () => {
    expect(nextMenuIndex("ArrowUp", 1, 3)).toBe(0);
    expect(nextMenuIndex("ArrowUp", 0, 3)).toBe(2);
  });
  it("Home і End", () => {
    expect(nextMenuIndex("Home", 2, 3)).toBe(0);
    expect(nextMenuIndex("End", 0, 3)).toBe(2);
  });
  it("без активного пункту (-1)", () => {
    expect(nextMenuIndex("ArrowDown", -1, 3)).toBe(0);
    expect(nextMenuIndex("ArrowUp", -1, 3)).toBe(2);
  });
  it("порожній список -> -1", () => {
    for (const k of ["ArrowDown", "ArrowUp", "Home", "End"]) expect(nextMenuIndex(k, 0, 0)).toBe(-1);
  });
  it("інша клавіша не змінює індекс", () => {
    expect(nextMenuIndex("a", 1, 3)).toBe(1);
  });
});
