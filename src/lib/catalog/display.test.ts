import { describe, expect, it } from "vitest";
import { cardSubtitle, groupKindLabel } from "./display";

describe("cardSubtitle", () => {
  it("гурт, учасниця, альбом", () => {
    expect(cardSubtitle({ groupName: "A", memberName: "B", albumTitle: "C" })).toBe("A · B · C");
  });
  it("соло (за kind): учасниця пропускається", () => {
    expect(cardSubtitle({ groupName: "IU", memberName: "IU", albumTitle: "Love poem", groupKind: "solo" })).toBe(
      "IU · Love poem",
    );
    expect(cardSubtitle({ groupName: "iu", memberName: "IU", groupKind: "solo" })).toBe("iu");
  });
  it("без учасниці й альбому", () => {
    expect(cardSubtitle({ groupName: "A", memberName: null, albumTitle: null })).toBe("A");
  });
});

describe("groupKindLabel", () => {
  it("підписи", () => {
    expect(groupKindLabel("group")).toBe("Гурт");
    expect(groupKindLabel("solo")).toBe("Соло");
  });
});

import { isUnit, memberLabel } from "./display";

describe("юніт-підпис", () => {
  const yuna = { id: "2", name: "Yuna" };
  const yeji = { id: "1", name: "Yeji" };
  it("memberLabel: 0 -> null, 1 -> ім'я, 2+ -> за алфавітом", () => {
    expect(memberLabel([])).toBeNull();
    expect(memberLabel([yuna])).toBe("Yuna");
    expect(memberLabel([yuna, yeji])).toBe("Yeji, Yuna");
  });
  it("не мутує вхід", () => {
    const m = [yuna, yeji];
    memberLabel(m);
    expect(m[0]).toBe(yuna);
  });
  it("isUnit: від 2", () => {
    expect(isUnit([])).toBe(false);
    expect(isUnit([yuna])).toBe(false);
    expect(isUnit([yuna, yeji])).toBe(true);
  });
  it("cardSubtitle з юнітом і соло", () => {
    expect(cardSubtitle({ groupName: "ITZY", memberName: memberLabel([yuna, yeji]), albumTitle: "A" })).toBe(
      "ITZY · Yeji, Yuna · A",
    );
    expect(cardSubtitle({ groupName: "IU", memberName: "IU", groupKind: "solo" })).toBe("IU");
  });
});
