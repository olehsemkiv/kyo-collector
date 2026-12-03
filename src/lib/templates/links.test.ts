import { describe, expect, it } from "vitest";
import { templateHref, templatesBaseHref } from "./links";

describe("templates links", () => {
  it("base", () => {
    expect(templatesBaseHref(null)).toBe("/templates");
    expect(templatesBaseHref("ann")).toBe("/u/ann/templates");
    expect(templatesBaseHref("a/b")).toBe("/u/a%2Fb/templates");
  });
  it("templateHref", () => {
    expect(templateHref("/u/ann/templates", "T", { show: "missing" })).toBe("/u/ann/templates/T?show=missing");
    expect(templateHref("/templates", "T", { show: "all" })).toBe("/templates/T");
    expect(templateHref("/templates", "T")).toBe("/templates/T");
  });
});
