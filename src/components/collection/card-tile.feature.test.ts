import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/(app)/cards/collection-actions", () => ({
  setCardFeatured: vi.fn(),
  addToCollection: vi.fn(),
}));

import { CardTile } from "./card-tile";
import type { CardListItem } from "@/lib/types/card";

const card = (over: Partial<CardListItem> = {}): CardListItem => ({
  id: "11111111-1111-4111-8111-111111111111",
  caption: "Cap",
  image_path: "x",
  quantity: 1,
  created_at: "2026-01-01",
  status: "have",
  group: { id: "g", name: "G", kind: "group" },
  members: [],
  album_title: null,
  ...over,
});
const render = (props: Parameters<typeof CardTile>[0]) =>
  renderToStaticMarkup(createElement(CardTile, props));

describe("CardTile feature", () => {
  it("toggle + have: кнопка-зірочка поза посиланням", () => {
    const html = render({ card: card(), sizes: "1px", feature: "toggle" });
    expect(html).toContain('aria-label="У вітрині: Cap"');
    expect(html).toContain('aria-pressed="false"');
    expect(html.indexOf("</a>")).toBeLessThan(html.indexOf("<button"));
  });

  it("toggle + featured: стан натиснуто", () => {
    const html = render({ card: card({ featured: true }), sizes: "1px", feature: "toggle" });
    expect(html).toContain('aria-label="У вітрині: Cap"');
    expect(html).toContain('aria-pressed="true"');
  });

  it("toggle + не have: кнопки немає", () => {
    for (const status of ["shipping", "wishlist"] as const) {
      expect(render({ card: card({ status }), sizes: "1px", feature: "toggle" })).not.toContain("<button");
    }
  });

  it("badge: ★ лише для featured, без кнопки", () => {
    const on = render({ card: card({ featured: true }), sizes: "1px", feature: "badge" });
    expect(on).toContain('aria-label="У вітрині"');
    expect(on).not.toContain("<button");
    const off = render({ card: card(), sizes: "1px", feature: "badge" });
    expect(off).not.toContain("У вітрині");
  });

  it("без feature: ні кнопки, ні значка", () => {
    const html = render({ card: card({ featured: true }), sizes: "1px" });
    expect(html).not.toContain("<button");
    expect(html).not.toContain("У вітрині");
  });

  it("каталог (catalogAction) ігнорує feature", () => {
    const html = render({
      card: card({ featured: true }),
      sizes: "1px",
      feature: "toggle",
      catalogAction: { myStatus: "have" },
    });
    expect(html).not.toContain("вітрин");
  });
});
