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
