import { describe, expect, it } from "vitest";
import { parseMembers } from "./members";

describe("parseMembers", () => {
  it("валідний jsonb", () => {
    expect(parseMembers([{ id: "1", name: "Yeji" }, { id: "2", name: "Yuna" }])).toEqual([
      { id: "1", name: "Yeji" },
      { id: "2", name: "Yuna" },
    ]);
  });
  it("null / undefined / не масив -> []", () => {
    expect(parseMembers(null)).toEqual([]);
    expect(parseMembers(undefined)).toEqual([]);
    expect(parseMembers({ id: "1", name: "x" })).toEqual([]);
    expect(parseMembers("x")).toEqual([]);
  });
  it("сміття відкидається поелементно", () => {
    expect(parseMembers([null, 1, { id: 1, name: "x" }, { id: "", name: "x" }, { id: "3", name: "ok" }])).toEqual([
      { id: "3", name: "ok" },
    ]);
  });
});
