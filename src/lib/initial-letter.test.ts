import { describe, expect, it } from "vitest";
import { initialLetter } from "./initial-letter";

describe("initialLetter", () => {
  it("перша літера у верхньому регістрі", () => {
    expect(initialLetter("bravo")).toBe("B");
    expect(initialLetter("  їжак")).toBe("Ї");
  });
  it("не ріже сурогатні пари", () => {
    expect(initialLetter("🎵 mix")).toBe("🎵");
  });
  it("порожній рядок -> ?", () => {
    expect(initialLetter("")).toBe("?");
    expect(initialLetter("   ")).toBe("?");
  });
});
