import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/image", () => ({
  default: (p: { src: string; alt: string }) => createElement("img", { src: p.src, alt: p.alt }),
}));

import type { CardListItem } from "@/lib/types/card";
import { countAlbums, ProfileSummaryStrip } from "./profile-summary-strip";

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
const strip = (over: Partial<Parameters<typeof ProfileSummaryStrip>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(ProfileSummaryStrip, {
      recent: Array.from({ length: 12 }, (_, i) => card(i)),
      cards: 20,
      copies: 20,
      groups: 3,
      albums: 5,
      collectionHref: "/cards",
      ...over,
    }),
  );

describe("countAlbums", () => {
  it("різні album_id без null", () => {
    expect(countAlbums([{ album_id: "a" }, { album_id: "a" }, { album_id: null }, { album_id: "b" }])).toBe(2);
  });
});

describe("ProfileSummaryStrip", () => {
  it("показує 6 мініатюр, що ведуть на сторінку картки, і +N на колекцію", () => {
    const html = strip();
    expect(html.match(/href="\/cards\/c\d+"/g)).toHaveLength(6);
    expect(html).toContain('href="/cards"');
    expect(html).toContain(">+14<");
    expect(html).toContain('aria-label="Картка 0"');
  });

  it("без +N, коли карток не більше 6", () => {
    const html = strip({ recent: [card(1), card(2)], cards: 2, copies: 2 });
    expect(html).not.toContain(">+");
  });

  it("друг: посилання з ?from=", () => {
    expect(strip({ fromUsername: "bob" })).toContain('href="/cards/c0?from=bob"');
  });

  it("копії лише коли відрізняються; альбоми лише коли є", () => {
    expect(strip()).not.toContain("копі");
    expect(strip({ copies: 25 })).toContain("копій");
    expect(strip({ albums: 0 })).not.toContain("альбом");
    expect(strip()).toContain("альбомів");
  });

  it("підписи без капсу", () => {
    expect(strip()).not.toContain("uppercase");
  });
});
