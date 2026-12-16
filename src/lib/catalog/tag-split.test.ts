import { describe, expect, it } from "vitest";
import { mergeTagSelection, primarySelection, restSelection, splitTags } from "./tag-split";

const t = (id: string, name: string, is_system = false) => ({ id, name, is_system });
const tags = [t("5", "Lightstick"), t("1", "POB", true), t("4", "Bias"), t("2", "Альбом", true), t("3", "Dicon")];

describe("splitTags", () => {
  it("системні — основні, решта окремо; сортування uk, потім id", () => {
    const { primary, rest } = splitTags(tags);
    expect(primary.map((x) => x.id)).toEqual(["2", "1"]);
    expect(rest.map((x) => x.id)).toEqual(["4", "3", "5"]);
  });
  it("не мутує вхід; порожній вхід", () => {
    const copy = [...tags];
    splitTags(tags);
    expect(tags).toEqual(copy);
    expect(splitTags([])).toEqual({ primary: [], rest: [] });
  });
  it("лише основні -> rest порожній", () => {
    expect(splitTags([t("1", "POB", true)]).rest).toEqual([]);
  });
});

describe("вибір", () => {
  it("mergeTagSelection без дублікатів", () => {
    expect(mergeTagSelection(["1", "2"], ["2", "5"])).toEqual(["1", "2", "5"]);
  });
  it("restSelection / primarySelection розділяють вибір", () => {
    const { primary, rest } = splitTags(tags);
    const sel = ["1", "5", "3", "gone"];
    expect(primarySelection(sel, primary)).toEqual(["1"]);
    expect(restSelection(sel, rest)).toEqual(["5", "3"]);
  });
  it("повторний merge відновлює вибір (тег з «Інших» не губиться)", () => {
    const { primary, rest } = splitTags(tags);
    const sel = ["2", "4"];
    expect(mergeTagSelection(primarySelection(sel, primary), restSelection(sel, rest)).sort()).toEqual(["2", "4"]);
  });
});
