import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/components/collection/feature-toggle", () => ({
  FeatureToggle: () => createElement("button", { "data-toggle": "1" }),
}));

import type { CardListItem } from "@/lib/types/card";
import { ShowcaseSection } from "./showcase-section";

const card = (i: number): CardListItem => ({
  id: `c${i}`,
  caption: `Підпис ${i}`,
  image_path: "x",
  quantity: 1,
  created_at: "2026-01-01",
  status: "have",
  group: { id: "g", name: "Група", kind: "group" },
  member: null,
  album_title: null,
  featured: true,
});
const render = (n: number, isOwner: boolean, fromUsername?: string, error = false) =>
  renderToStaticMarkup(
    createElement(ShowcaseSection, {
      items: Array.from({ length: n }, (_, i) => card(i)),
      error,
      isOwner,
      fromUsername,
    }),
  );

describe("ShowcaseSection (справжні дочірні компоненти)", () => {
  it("порожня вітрина друга -> порожній рядок (навіть з fromUsername)", () => {
    expect(render(0, false, "bob")).toBe("");
  });
  it("власник без карток -> ShowcaseEmpty з посиланням на /cards, без зірочок і сцени-списку", () => {
    const html = render(0, true);
    expect(html).toContain('href="/cards"');
    expect(html).toContain("0 / 12");
    expect(html).not.toContain("<li");
    expect(html).not.toContain("data-toggle");
  });
  it("друг із картками: без зірочок, усі посилання з ?from=, без лічильника", () => {
    const html = render(3, false, "bob");
    expect(html).not.toContain("data-toggle");
    expect(html).not.toContain("/ 12");
    for (let i = 0; i < 3; i++) expect(html).toContain(`href="/cards/c${i}?from=bob"`);
  });
  it("власник: зірочки, посилання без ?from=", () => {
    const html = render(3, true);
    expect(html.match(/data-toggle/g)).toHaveLength(3);
    expect(html).not.toContain("?from=");
  });
  it("порядок: перша в items — головна (data-hero), решта в тому ж порядку", () => {
    const html = render(4, false, "bob");
    expect(html.indexOf("data-hero")).toBeGreaterThan(-1);
    expect(html.indexOf("data-hero")).toBeLessThan(html.indexOf("/cards/c1"));
    const pos = [0, 1, 2, 3].map((i) => html.indexOf(`/cards/c${i}?`));
    expect([...pos].sort((a, b) => a - b)).toEqual(pos);
  });
  it("помилка має пріоритет над порожнім списком", () => {
    expect(render(0, true, undefined, true)).toContain("Не вдалося завантажити вітрину");
    expect(render(0, true, undefined, true)).not.toContain("Обрати картки");
  });
});
