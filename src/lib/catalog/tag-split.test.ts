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

import { isFilterPrimaryTag, splitFilterTags } from "./tag-split";

describe("splitFilterTags (фільтри: Альбом, POB, Other)", () => {
  const tags = [
    { id: "1", name: "Фансайн", is_system: true },
    { id: "2", name: "other", is_system: false },
    { id: "3", name: "POB", is_system: true },
    { id: "4", name: "Івент", is_system: true },
    { id: "5", name: "Альбом", is_system: true },
    { id: "6", name: "Dicon", is_system: false },
  ];
  it("основні — у порядку Альбом, POB, Other (регістр не важливий); решта, з Івент/Фансайн, за назвою", () => {
    const { primary, rest } = splitFilterTags(tags);
    expect(primary.map((t) => t.id)).toEqual(["5", "3", "2"]);
    expect(rest.map((t) => t.name)).toEqual(["Івент", "Фансайн", "Dicon"]);
  });
  it("isFilterPrimaryTag ігнорує пробіли й регістр", () => {
    expect(isFilterPrimaryTag({ name: " pob " })).toBe(true);
    expect(isFilterPrimaryTag({ name: "Івент" })).toBe(false);
  });
});
