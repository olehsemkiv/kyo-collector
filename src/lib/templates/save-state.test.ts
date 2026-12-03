import { describe, expect, it } from "vitest";
import { addAriaLabel, removeAriaLabel, templateSaveState } from "./save-state";

describe("templateSaveState", () => {
  it("автор має пріоритет", () => {
    expect(templateSaveState({ viewer_is_author: true, viewer_saved: true })).toBe("author");
  });
  it("saved / not_saved", () => {
    expect(templateSaveState({ viewer_is_author: false, viewer_saved: true })).toBe("saved");
    expect(templateSaveState({ viewer_is_author: false, viewer_saved: false })).toBe("not_saved");
  });
  it("aria з назвою", () => {
    expect(addAriaLabel("IVE")).toContain("IVE");
    expect(removeAriaLabel("IVE")).toContain("IVE");
  });
});
