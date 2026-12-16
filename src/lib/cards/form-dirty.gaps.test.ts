import { describe, expect, it } from "vitest";
import { CREATE_DEFAULTS, cardFormSnapshot, isCardFormDirty, type CardFormValues } from "./form-dirty";

const empty: CardFormValues = {
  caption: "", groupId: "", memberId: "", isUnit: false, unitIds: [], albumId: "", tagIds: [], hasPhoto: false,
};
const snap = (p: Partial<CardFormValues> = {}) => cardFormSnapshot({ ...empty, ...p });
const edit: CardFormValues = {
  caption: "Ver. A", groupId: "g", memberId: "m", isUnit: true, unitIds: ["u2", "u1"],
  albumId: "al", tagIds: ["t2", "t1"], hasPhoto: true, addStatus: "shipping", quantity: "3", note: "n",
};

describe("form-dirty: прогалини", () => {
  it("edit-режим: початковий знімок == поточний -> чиста", () => {
    expect(isCardFormDirty(cardFormSnapshot(edit), cardFormSnapshot({ ...edit }))).toBe(false);
  });
  it("edit-режим: будь-яке одне поле -> брудна", () => {
    const base = cardFormSnapshot(edit);
    const patches: Partial<CardFormValues>[] = [
      { caption: "B" }, { groupId: "g2" }, { memberId: "" }, { isUnit: false }, { unitIds: ["u1"] },
      { albumId: "" }, { tagIds: ["t1"] }, { hasPhoto: false }, { addStatus: "have" }, { quantity: "4" }, { note: "" },
    ];
    for (const p of patches) expect(isCardFormDirty(base, cardFormSnapshot({ ...edit, ...p })), JSON.stringify(p)).toBe(true);
  });
  it("пробіли в caption/note обрізаються: лише пробіли — не зміна", () => {
    expect(isCardFormDirty(snap(), snap({ caption: "   ", note: " \n " }))).toBe(false);
    expect(isCardFormDirty(snap({ caption: "A" }), snap({ caption: "  A  " }))).toBe(false);
  });
  it("внутрішні пробіли в caption — зміна", () => {
    expect(isCardFormDirty(snap({ caption: "A B" }), snap({ caption: "A  B" }))).toBe(true);
  });
  it("регістр caption має значення", () => {
    expect(isCardFormDirty(snap({ caption: "a" }), snap({ caption: "A" }))).toBe(true);
  });
  it("теги: додав і прибрав той самий -> чиста", () => {
    const init = snap({ tagIds: ["a"] });
    const after = snap({ tagIds: new Set(["a"]) });
    expect(isCardFormDirty(init, after)).toBe(false);
  });
  it("теги: заміна одного іншим тієї ж кількості -> брудна", () => {
    expect(isCardFormDirty(snap({ tagIds: ["a", "b"] }), snap({ tagIds: ["a", "c"] }))).toBe(true);
  });
  it("теги: Set і масив еквівалентні, порядок вставки не важить", () => {
    expect(isCardFormDirty(snap({ tagIds: new Set(["b", "a"]) }), snap({ tagIds: ["a", "b"] }))).toBe(false);
  });
  it("юніт-учасниці: той самий набір в іншому порядку -> чиста; інший склад -> брудна", () => {
    expect(isCardFormDirty(snap({ isUnit: true, unitIds: ["a", "b"] }), snap({ isUnit: true, unitIds: ["b", "a"] }))).toBe(false);
    expect(isCardFormDirty(snap({ isUnit: true, unitIds: ["a", "b"] }), snap({ isUnit: true, unitIds: ["a", "c"] }))).toBe(true);
    expect(isCardFormDirty(snap({ isUnit: true, unitIds: ["a", "b"] }), snap({ isUnit: true, unitIds: ["a", "b", "c"] }))).toBe(true);
  });
  it("перемикання юніт -> не юніт з тими самими unitIds -> брудна", () => {
    expect(isCardFormDirty(snap({ isUnit: true, unitIds: ["a", "b"] }), snap({ isUnit: false, unitIds: ["a", "b"] }))).toBe(true);
  });
  it("фото: з'явилось і зникло -> чиста; edit з фото -> прибрали -> брудна", () => {
    expect(isCardFormDirty(snap(), snap({ hasPhoto: true }))).toBe(true);
    expect(isCardFormDirty(snap({ hasPhoto: true }), snap({ hasPhoto: false }))).toBe(true);
    expect(isCardFormDirty(snap({ hasPhoto: true }), snap({ hasPhoto: true }))).toBe(false);
  });
  it("create-значення за замовчуванням: явні defaults == відсутні", () => {
    expect(isCardFormDirty(snap(), snap({ ...CREATE_DEFAULTS }))).toBe(false);
    expect(CREATE_DEFAULTS).toEqual({ addStatus: "have", quantity: "1", note: "" });
  });
  it("кількість «1» vs «01» / «1 » — вважається зміною (рядкове порівняння)", () => {
    expect(isCardFormDirty(snap(), snap({ quantity: "01" }))).toBe(true);
  });
  it("знімок не залежить від подальшої мутації вхідних масивів", () => {
    const ids = ["b", "a"];
    const s = cardFormSnapshot({ ...empty, unitIds: ids, tagIds: ids });
    ids.push("z");
    expect(s.unitIds).toEqual(["a", "b"]);
    expect(s.tagIds).toEqual(["a", "b"]);
  });
  it("знімок не мутує вхідний порядок", () => {
    const ids = ["b", "a"];
    cardFormSnapshot({ ...empty, unitIds: ids });
    expect(ids).toEqual(["b", "a"]);
  });
  it("дублікати в tagIds (масив) відрізняються від унікальних", () => {
    // Фіксуємо поведінку: масив ["a","a"] != ["a"] (на практиці tagIds — Set).
    expect(isCardFormDirty(snap({ tagIds: ["a"] }), snap({ tagIds: ["a", "a"] }))).toBe(true);
  });
});
