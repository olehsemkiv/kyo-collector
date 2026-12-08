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
import { CollectionGrid } from "./collection-grid";
import { StatusBadge, StatusPhotoBadge } from "./status-badge";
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
const tile = (props: Partial<Parameters<typeof CardTile>[0]> & { card: CardListItem }) =>
  renderToStaticMarkup(createElement(CardTile, { sizes: "1px", ...props }));

describe("CardTile: бейджі на фото", () => {
  it("колекція: have без статус-бейджа, shipping/wishlist з підписом", () => {
    expect(tile({ card: card() })).not.toMatch(/В дорозі|Wishlist|У колекції/);
    expect(tile({ card: card({ status: "shipping" }) })).toContain("В дорозі");
    expect(tile({ card: card({ status: "wishlist" }) })).toMatch(/Wishlist|Бажан/i);
  });

  it("кількість ×N: лише >1 і не для wishlist", () => {
    expect(tile({ card: card({ quantity: 3 }) })).toContain("×3");
    expect(tile({ card: card({ quantity: 1 }) })).not.toContain("×");
    expect(tile({ card: card({ quantity: 3, status: "wishlist" }) })).not.toContain("×");
    expect(tile({ card: card({ quantity: 2, status: "shipping" }) })).toContain("×2");
  });

  it("каталог: have -> «У колекції», без кнопки додавання", () => {
    const html = tile({ card: card({ status: null as never }), catalogAction: { myStatus: "have" } });
    expect(html).toContain("У колекції");
    expect(html).not.toContain("<button");
  });

  it("каталог: shipping -> «В дорозі»; без запису -> кнопка «+», без бейджа", () => {
    expect(tile({ card: card(), catalogAction: { myStatus: "shipping" } })).toContain("В дорозі");
    const none = tile({ card: card(), catalogAction: { myStatus: null } });
    expect(none).toContain("<button");
    expect(none).toContain('aria-haspopup="menu"');
    expect(none).toContain('aria-label="Додати «Cap» в колекцію"');
    expect(none.slice(0, none.indexOf("</a>"))).not.toMatch(/У колекції|В дорозі/);
  });

  it("каталог: «+» і меню поза <a>; вкладених інтерактивних немає", () => {
    const html = tile({ card: card(), catalogAction: { myStatus: null } });
    const a = html.slice(html.indexOf("<a "), html.indexOf("</a>"));
    expect(a).not.toContain("<button");
    expect(a).not.toContain("popover");
    expect(a).not.toContain('role="menu"');
    expect(html.indexOf("</a>")).toBeLessThan(html.indexOf("<button"));
    expect(html.indexOf("</a>")).toBeLessThan(html.indexOf("popover"));
    expect(html).toContain('data-quick-add-scope=""');
    const withStar = tile({ card: card(), feature: "toggle" });
    const a2 = withStar.slice(withStar.indexOf("<a "), withStar.indexOf("</a>"));
    expect(a2.slice(1)).not.toMatch(/<button|<a /);
  });

  it("alt фото = підпис; посилання з from", () => {
    const html = tile({ card: card({ caption: "Jisoo" }), fromUsername: "a b" });
    expect(html).toContain('aria-label="Jisoo"');
    expect(html).toContain("?from=a%20b");
  });

  it("вузька плитка: статус лише іконкою (текст sr-only), плитка — @container", () => {
    const html = tile({ card: card({ status: "shipping" }), feature: "toggle" });
    expect(html).toContain("@container");
    expect(html).toContain("sr-only @[9.5rem]:not-sr-only");
    expect(html).toContain("В дорозі");
  });

  it("підписи мають title; lift лише на зоні посилання (lift-link)", () => {
    const html = tile({ card: card({ caption: "Long caption" }) });
    expect(html).toContain('title="Long caption"');
    expect(html).toContain("lift-link");
    expect(html).not.toMatch(/\blift\b(?!-)/);
  });

  it("каталог: «+» без нативного select і кнопки «Додати»", () => {
    const html = tile({ card: card(), catalogAction: { myStatus: null } });
    expect(html).not.toContain(">Додати<");
    expect(html).not.toContain("<select");
    expect(html).toContain('aria-label="Додати «Cap» в колекцію"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toMatch(/zinc|red-/);
  });

  it("бейджі лише з іконкою мають aria-hidden на svg", () => {
    const html = tile({ card: card({ featured: true }), feature: "badge" });
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"/);
  });
});

describe("StatusBadge / StatusPhotoBadge", () => {
  it("StatusBadge: null і have приховані, always показує have", () => {
    const r = (p: Parameters<typeof StatusBadge>[0]) => renderToStaticMarkup(createElement(StatusBadge, p));
    expect(r({ status: null })).toBe("");
    expect(r({ status: "have" })).toBe("");
    expect(r({ status: "have", always: true })).not.toBe("");
    expect(r({ status: "shipping" })).toContain("В дорозі");
  });

  it("StatusPhotoBadge: власний label", () => {
    const html = renderToStaticMarkup(createElement(StatusPhotoBadge, { status: "have", label: "У колекції" }));
    expect(html).toContain("У колекції");
  });
});

describe("CollectionGrid", () => {
  it("кожна картка в <li>; режим каталогу бере статус із мапи", () => {
    const items = [card({ id: "a" }), card({ id: "b" })];
    const html = renderToStaticMarkup(
      createElement(CollectionGrid, { items, myStatuses: new Map([["a", "have" as const]]) }),
    );
    expect(html.match(/<li/g)).toHaveLength(2);
    expect(html).toContain("У колекції");
    expect(html.match(/aria-haspopup="menu"/g)).toHaveLength(1);
  });
});
