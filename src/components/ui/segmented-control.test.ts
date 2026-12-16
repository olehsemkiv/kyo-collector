import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SegmentedControl } from "./segmented-control";

const OPTIONS = [
  { value: "have", label: "В наявності" },
  { value: "shipping", label: "В дорозі" },
  { value: "", label: "Не додавати" },
] as const;

const render = (props: Record<string, unknown> = {}) =>
  renderToStaticMarkup(
    createElement(SegmentedControl, { legend: "Статус", name: "status", options: OPTIONS, ...props } as never),
  );

describe("SegmentedControl (SSR)", () => {
  it("fieldset + legend і по radio на варіант з однаковим name", () => {
    const h = render();
    expect(h).toContain("<fieldset");
    expect(h).toMatch(/<legend[^>]*>Статус<\/legend>/);
    expect(h.match(/<input[^>]*type="radio"/g)).toHaveLength(3);
    expect(h.match(/name="status"/g)).toHaveLength(3);
    expect(h).toContain('value="shipping"');
    expect(h).toContain('value=""');
  });
  it("defaultValue -> checked на потрібному", () => {
    const h = render({ defaultValue: "shipping" });
    expect(h.match(/checked=""/g)).toHaveLength(1);
    expect(/<input[^>]*value="shipping"[^>]*checked=""|<input[^>]*checked=""[^>]*value="shipping"/.test(h)).toBe(true);
  });
  it("controlled value -> checked", () => {
    const h = render({ value: "have", onChange: () => {} });
    expect(h.match(/checked=""/g)).toHaveLength(1);
  });
  it("disabled -> fieldset disabled", () => {
    expect(render({ disabled: true })).toMatch(/<fieldset[^>]*disabled=""/);
  });
  it("legendHidden -> sr-only", () => {
    expect(render({ legendHidden: true })).toMatch(/<legend class="sr-only"/);
    expect(render()).not.toMatch(/<legend class="sr-only"/);
  });
  it("вибраний сегмент — акцент через has-checked", () => {
    const h = render();
    expect(h).toContain("has-checked:bg-accent");
    expect(h).toContain("has-checked:text-on-accent");
  });
  it("wrapOnNarrow -> сітка 2 колонки на вузькому", () => {
    expect(render({ wrapOnNarrow: true })).toContain("grid-cols-2");
  });
});
