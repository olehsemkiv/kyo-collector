import { describe, expect, it } from "vitest";
import { allUnitIds, memberIdOnDisable, pruneUnitIds, unitHint, unitIdsOnEnable } from "./unit-members";

describe("unit-members", () => {
  it("увімкнення переносить одиночну учасницю", () => {
    expect(unitIdsOnEnable("a")).toEqual(["a"]);
    expect(unitIdsOnEnable("")).toEqual([]);
  });
  it("вимкнення: рівно одна -> вона, інакше вся група", () => {
    expect(memberIdOnDisable(["a"])).toBe("a");
    expect(memberIdOnDisable([])).toBe("");
    expect(memberIdOnDisable(["a", "b"])).toBe("");
  });
  it("«Усі учасниці»", () => {
    expect(allUnitIds([{ id: "a" }, { id: "b" }])).toEqual(["a", "b"]);
  });
  it("підказка", () => {
    expect(unitHint(0)).toMatch(/щонайменше 2/i);
    expect(unitHint(3)).toBe("Обрано: 3");
  });
  it("prune відкидає невідомих", () => {
    expect(pruneUnitIds(["a", "x"], [{ id: "a" }])).toEqual(["a"]);
  });
});
