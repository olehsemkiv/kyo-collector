import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./showcase-stage", () => ({
  ShowcaseStage: () => createElement("div", { "data-stage": "1" }),
}));
vi.mock("./showcase-empty", () => ({
  ShowcaseEmpty: () =>
    createElement("div", null, createElement("a", { href: "/cards" }, "Обрати картки")),
}));

import { ShowcaseSection } from "./showcase-section";

const render = (p: { items: never[]; error: boolean; isOwner: boolean }) =>
  renderToStaticMarkup(createElement(ShowcaseSection, p));

describe("ShowcaseSection", () => {
  it("порожня вітрина друга не показується", () => {
    expect(render({ items: [], error: false, isOwner: false })).toBe("");
  });
  it("порожня своя вітрина — «порожня сцена» з посиланням на колекцію", () => {
    const m = render({ items: [], error: false, isOwner: true });
    expect(m).toContain("Обрати картки");
    expect(m).toContain('href="/cards"');
  });
  it("помилка показується і для друга, і для власника", () => {
    expect(render({ items: [], error: true, isOwner: false })).toContain("Не вдалося завантажити вітрину");
    expect(render({ items: [], error: true, isOwner: true })).toContain("Не вдалося завантажити вітрину");
  });
  it("непорожня вітрина рендерить сцену", () => {
    expect(render({ items: [{}] as never[], error: false, isOwner: false })).toContain("data-stage");
  });
});
