import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/components/collection/collection-grid", () => ({
  CollectionGrid: () => createElement("div", { "data-grid": "1" }),
}));

import { ShowcaseSection } from "./showcase-section";

const render = (p: { items: never[]; error: boolean; isOwner: boolean }) =>
  renderToStaticMarkup(createElement(ShowcaseSection, p));

describe("ShowcaseSection", () => {
  it("порожня вітрина друга не показується", () => {
    expect(render({ items: [], error: false, isOwner: false })).toBe("");
  });
  it("порожня своя вітрина — EmptyState з посиланням на колекцію", () => {
    const m = render({ items: [], error: false, isOwner: true });
    expect(m).toContain("Вітрина порожня");
    expect(m).toContain('href="/cards"');
  });
  it("помилка показується і для друга", () => {
    expect(render({ items: [], error: true, isOwner: false })).toContain("Не вдалося завантажити вітрину");
  });
  it("непорожня вітрина рендерить сітку", () => {
    expect(render({ items: [{}] as never[], error: false, isOwner: false })).toContain("data-grid");
  });
});
