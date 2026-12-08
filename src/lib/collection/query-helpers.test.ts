import { describe, expect, it } from "vitest";
import {
  captionPattern,
  escapeLike,
  pageRange,
  pluralCards,
  sortSpec,
  totalPages,
} from "./query-helpers";

describe("escapeLike", () => {
  it("екранує спецсимволи", () => {
    expect(escapeLike("50%")).toBe("50\\%");
    expect(escapeLike("a_b")).toBe("a\\_b");
    expect(escapeLike("C:\\x")).toBe("C:\\\\x");
    expect(escapeLike("plain")).toBe("plain");
  });
  it("captionPattern", () => {
    expect(captionPattern("a_b")).toBe("%a\\_b%");
  });
});

describe("sortSpec", () => {
  it("точні послідовності", () => {
    expect(sortSpec("new")).toEqual([
      { column: "created_at", ascending: false },
      { column: "id", ascending: false },
    ]);
    expect(sortSpec("old")).toEqual([
      { column: "created_at", ascending: true },
      { column: "id", ascending: true },
    ]);
    expect(sortSpec("caption").map((k) => k.column)).toEqual(["caption", "created_at", "id"]);
    expect(sortSpec("group")).toEqual([
      { column: "group_name", ascending: true },
      { column: "member_names", ascending: true, nullsFirst: true },
      { column: "caption", ascending: true },
      { column: "id", ascending: true },
    ]);
    expect(sortSpec("qty")).toEqual([
      { column: "quantity", ascending: false },
      { column: "created_at", ascending: false },
      { column: "id", ascending: false },
    ]);
  });
  it("останній ключ завжди id", () => {
    for (const s of ["new", "old", "caption", "group", "qty"] as const) {
      expect(sortSpec(s).at(-1)!.column).toBe("id");
    }
  });
});

describe("pagination", () => {
  it("pageRange", () => {
    expect(pageRange(1, 48)).toEqual({ from: 0, to: 47 });
    expect(pageRange(3, 48)).toEqual({ from: 96, to: 143 });
  });
  it("totalPages", () => {
    expect([0, 48, 49, 96, 97].map((n) => totalPages(n, 48))).toEqual([1, 1, 2, 2, 3]);
  });
});

describe("pluralCards", () => {
  it("українські форми", () => {
    const cases: [number, string][] = [
      [0, "карток"], [1, "картку"], [2, "картки"], [4, "картки"], [5, "карток"],
      [11, "карток"], [12, "карток"], [21, "картку"], [22, "картки"], [101, "картку"], [111, "карток"],
    ];
    for (const [n, w] of cases) expect(pluralCards(n)).toBe(w);
  });
});
