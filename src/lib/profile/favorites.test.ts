import { describe, expect, it } from "vitest";
import {
  buildFavoriteOptions,
  favoriteAlbumLabel,
  favoriteMemberLabel,
  parseFavoritesInput,
} from "./favorites";

const G = "11111111-1111-4111-8111-111111111111";
const grp = { id: "g1", name: "IVE", kind: "group" as const };
const solo = { id: "g2", name: "IU", kind: "solo" as const };

describe("мітки", () => {
  it("учасниця: «Ім'я · Гурт», соло — лише ім'я", () => {
    expect(favoriteMemberLabel({ name: "Wonyoung", group: grp })).toBe("Wonyoung · IVE");
    expect(favoriteMemberLabel({ name: "IU", group: solo })).toBe("IU");
    expect(favoriteMemberLabel({ name: "X", group: null })).toBe("X");
  });
  it("альбом: «Назва · рік», без року — лише назва", () => {
    expect(favoriteAlbumLabel({ title: "Love Dive", year: 2022 })).toBe("Love Dive · 2022");
    expect(favoriteAlbumLabel({ title: "Love Dive", year: null })).toBe("Love Dive");
  });
});

describe("buildFavoriteOptions", () => {
  const groups = [
    { id: "g1", name: "ITZY", kind: "group" as const },
    { id: "g2", name: "aespa", kind: "group" as const },
    { id: "g3", name: "Порожній", kind: "group" as const },
  ];
  const members = [
    { id: "m1", group_id: "g1", name: "Yeji", photo_path: "p1" },
    { id: "m2", group_id: "g2", name: "Karina", photo_path: null },
    { id: "m0", group_id: "g1", name: "Chaeryeong", photo_path: null },
    { id: "mx", group_id: "nope", name: "Сирота", photo_path: null },
  ];
  const albums = [
    { id: "a1", group_id: "g1", title: "Old", year: 2019, release_date: null, cover_path: "c1" },
    { id: "a2", group_id: "g1", title: "New", year: 2023, release_date: null, cover_path: null },
  ];
  const o = buildFavoriteOptions(groups, members, albums);

  it("секції за гуртом (за назвою), порожні гурти без секції", () => {
    expect(o.memberSections.map((s) => s.label)).toEqual(["aespa", "ITZY"]);
    expect(o.albumSections.map((s) => s.label)).toEqual(["ITZY"]);
  });
  it("учасниці: за гуртом, потім за назвою; сироти відкидаються; thumb круглий", () => {
    expect(o.memberOptions.map((x) => x.label)).toEqual(["Karina", "Chaeryeong", "Yeji"]);
    expect(o.memberOptions.every((x) => x.thumb?.shape === "round")).toBe(true);
    expect(o.memberOptions[2].thumb?.path).toBe("p1");
    expect(o.memberOptions[0].section).toBe("g2");
  });
  it("альбоми: новіші першими, рік у description, thumb квадратний", () => {
    expect(o.albumOptions.map((x) => x.label)).toEqual(["New", "Old"]);
    expect(o.albumOptions[0].description).toBe("2023");
    expect(o.albumOptions.every((x) => x.thumb?.shape === "square")).toBe(true);
  });
});

describe("parseFavoritesInput", () => {
  it("порожньо -> null", () => {
    expect(parseFavoritesInput({ favoriteMemberId: "", favoriteAlbumId: "  " })).toEqual({
      ok: true,
      data: { memberId: null, albumId: null },
    });
  });
  it("валідні uuid", () => {
    expect(parseFavoritesInput({ favoriteMemberId: G, favoriteAlbumId: G.toUpperCase() })).toEqual({
      ok: true,
      data: { memberId: G, albumId: G.toUpperCase() },
    });
  });
  it("сміття й ін'єкція -> помилка поля", () => {
    const r = parseFavoritesInput({ favoriteMemberId: "x", favoriteAlbumId: `${G}'); drop table x;--` });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.memberId).toBeTruthy();
      expect(r.errors.albumId).toBeTruthy();
    }
  });
});
