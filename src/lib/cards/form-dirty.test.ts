import { describe, expect, it } from "vitest";
import { cardFormSnapshot, isCardFormDirty, type CardFormValues } from "./form-dirty";

const empty: CardFormValues = {
  caption: "",
  groupId: "",
  memberId: "",
  isUnit: false,
  unitIds: [],
  albumId: "",
  tagIds: new Set<string>(),
  hasPhoto: false,
};
const snap = (p: Partial<CardFormValues> = {}) => cardFormSnapshot({ ...empty, ...p });
const dirty = (p: Partial<CardFormValues>) => isCardFormDirty(snap(), snap(p));

describe("isCardFormDirty", () => {
  it("порожня create-форма чиста", () => {
    expect(dirty({})).toBe(false);
  });
  it.each<[string, Partial<CardFormValues>]>([
    ["caption", { caption: "Ver. A" }],
    ["group", { groupId: "g" }],
    ["member", { memberId: "m" }],
    ["unit", { isUnit: true }],
    ["unitIds", { unitIds: ["a", "b"] }],
    ["album", { albumId: "al" }],
    ["tags", { tagIds: new Set(["t"]) }],
    ["photo", { hasPhoto: true }],
    ["status", { addStatus: "wishlist" }],
    ["quantity", { quantity: "2" }],
    ["note", { note: "x" }],
  ])("%s робить форму брудною", (_n, patch) => {
    expect(dirty(patch)).toBe(true);
  });
  it("порядок tagIds/unitIds не важить", () => {
    const a = snap({ tagIds: ["1", "2"], unitIds: ["x", "y"] });
    const b = snap({ tagIds: new Set(["2", "1"]), unitIds: ["y", "x"] });
    expect(isCardFormDirty(a, b)).toBe(false);
  });
  it("пробіли в caption/note не роблять брудною", () => {
    expect(dirty({ caption: "   ", note: "  \n" })).toBe(false);
  });
  it("edit з initial чистий, зміна — брудна", () => {
    const init = snap({ caption: "A", groupId: "g", tagIds: ["t"] });
    expect(isCardFormDirty(init, snap({ caption: " A ", groupId: "g", tagIds: ["t"] }))).toBe(false);
    expect(isCardFormDirty(init, snap({ caption: "B", groupId: "g", tagIds: ["t"] }))).toBe(true);
  });
});

describe("isCardFormDirty: селекти й теги", () => {
  it("зміна гурту — брудна, повернення до початкового — чиста", () => {
    const initial = snap({ groupId: "g1" });
    expect(isCardFormDirty(initial, snap({ groupId: "g2" }))).toBe(true);
    expect(isCardFormDirty(initial, snap({ groupId: "g1" }))).toBe(false);
  });
  it("тег із «Інших» робить форму брудною, зняття — чистою", () => {
    expect(isCardFormDirty(snap({ tagIds: ["sys"] }), snap({ tagIds: ["sys", "other"] }))).toBe(true);
    expect(isCardFormDirty(snap({ tagIds: ["sys"] }), snap({ tagIds: ["sys"] }))).toBe(false);
  });
});
