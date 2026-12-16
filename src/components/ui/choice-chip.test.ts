import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ChoiceChip } from "./choice-chip";

describe("ChoiceChip (SSR)", () => {
  const h = renderToStaticMarkup(createElement(ChoiceChip, { label: "Довга назва тегу", name: "tag", value: "1" }));
  it("завжди checkbox", () => {
    expect(h).toContain('type="checkbox"');
    expect(h).not.toContain('type="radio"');
  });
  it("галочка видима лише для вибраного (CSS-стан)", () => {
    expect(h).toMatch(/<svg[^>]*aria-hidden="true"/);
    expect(h).toContain("hidden");
    expect(h).toContain("group-has-checked:block");
  });
  it("title і truncate лишились", () => {
    expect(h).toContain('title="Довга назва тегу"');
    expect(h).toContain("truncate");
  });
});
