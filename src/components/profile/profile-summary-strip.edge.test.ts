import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({
  default: (p: { src: string; alt: string }) => createElement("img", { src: p.src, alt: p.alt }),
}));

import type { CardListItem } from "@/lib/types/card";
import { countAlbums, ProfileSummaryStrip, STRIP_THUMBS } from "./profile-summary-strip";

const card = (i: number): CardListItem => ({
  id: `c${i}`,
  caption: `Картка ${i}`,
  image_path: "x",
  quantity: 1,
  created_at: "2026-01-01",
  status: "have",
  group: { id: "g", name: "G", kind: "group" },
  member: null,
  album_title: null,
});
const cards = (n: number) => Array.from({ length: n }, (_, i) => card(i));
const strip = (over: Partial<Parameters<typeof ProfileSummaryStrip>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(ProfileSummaryStrip, {
      recent: cards(3),
      cards: 3,
      copies: 3,
      groups: 1,
      albums: 1,
      collectionHref: "/cards",
      ...over,
    }),
  );
const thumbs = (html: string) => (html.match(/href="\/cards\/c\d+/g) ?? []).length;

describe("ProfileSummaryStrip: межі кількості", () => {
  it("ліміт мініатюр = 6", () => expect(STRIP_THUMBS).toBe(6));

  it("0 карток: без мініатюр і без +N, не падає", () => {
    const html = strip({ recent: [], cards: 0, copies: 0, groups: 0, albums: 0 });
    expect(thumbs(html)).toBe(0);
    expect(html).not.toContain(">+");
    expect(html).not.toContain("<ul");
  });

  it("рівно 6 карток: 6 мініатюр, без +N", () => {
    const html = strip({ recent: cards(6), cards: 6, copies: 6 });
    expect(thumbs(html)).toBe(6);
    expect(html).not.toContain(">+");
  });

  it("7 карток: 6 мініатюр і +1", () => {
    const html = strip({ recent: cards(7), cards: 7, copies: 7 });
    expect(thumbs(html)).toBe(6);
    expect(html).toContain(">+1<");
  });

  it("recent має 12, а всього 6: +N немає (не від'ємне)", () => {
    const html = strip({ recent: cards(12), cards: 6, copies: 6 });
    expect(thumbs(html)).toBe(6);
    expect(html).not.toContain(">+");
    expect(html).not.toContain("+-");
  });

  it("recent коротший за cards (лише 'have' у recent): +N рахує різницю", () => {
    const html = strip({ recent: cards(2), cards: 10, copies: 10 });
    expect(thumbs(html)).toBe(2);
    expect(html).toContain(">+8<");
  });

  it("перші 6 — саме найновіші за порядком recent", () => {
    const html = strip({ recent: cards(9), cards: 9, copies: 9 });
    expect(html).toContain('href="/cards/c0"');
    expect(html).toContain('href="/cards/c5"');
    expect(html).not.toContain('href="/cards/c6"');
  });

  it("+N веде на collectionHref друга", () => {
    const html = strip({
      recent: cards(8),
      cards: 8,
      copies: 8,
      collectionHref: "/u/bob/collection",
      fromUsername: "bob",
    });
    expect(html).toContain('href="/u/bob/collection"');
    expect(html).toContain('href="/cards/c0?from=bob"');
  });

  it("aria-label +N вживає правильну множину", () => {
    expect(strip({ recent: cards(7), cards: 7, copies: 7 })).toMatch(/Ще 1 картк[аиу] у колекції/);
    expect(strip({ recent: cards(11), cards: 11, copies: 11 })).toMatch(/Ще 5 карток у колекції/);
  });
});

describe("ProfileSummaryStrip: статистика", () => {
  it("1 картка: однина", () => {
    const html = strip({ recent: cards(1), cards: 1, copies: 1, groups: 1, albums: 1 });
    expect(html).toContain("картка");
    expect(html).not.toContain("копі");
  });

  it("підпис екранується (caption з HTML)", () => {
    const html = strip({ recent: [{ ...card(0), caption: '"><script>' }] });
    expect(html).not.toContain("<script>");
  });
});

describe("countAlbums: краї", () => {
  it("порожній список -> 0", () => expect(countAlbums([])).toBe(0));
  it("лише null -> 0", () => expect(countAlbums([{ album_id: null }, { album_id: null }])).toBe(0));
  it("порожній рядок не рахується", () => expect(countAlbums([{ album_id: "" }])).toBe(0));
});
