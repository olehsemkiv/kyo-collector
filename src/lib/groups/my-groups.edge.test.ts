import { describe, expect, it } from "vitest";
import type { Album, Group, Member } from "@/lib/types/catalog";
import { buildMyGroups, compareGroupTiles, pickGroupImage, type GroupTile } from "./my-groups";

const g = (id: string, name: string, kind: "group" | "solo" = "group"): Group => ({ id, name, kind, created_by: null, created_at: "" });
const alb = (id: string, group_id: string, year: number | null, cover: string | null, release_date: string | null = null): Album => ({
  id, group_id, title: id, year, release_date, cover_path: cover, created_by: null,
});
const mem = (id: string, group_id: string, photo: string | null): Member => ({ id, group_id, name: id, photo_path: photo, created_by: null });
const tile = (id: string, name: string, have: number, onlyShipping = false): GroupTile => ({
  id, name, kind: "group", have, onlyShipping, image_path: null,
});

describe("pickGroupImage edge", () => {
  it("порожні дані -> null", () => {
    expect(pickGroupImage({ id: "G", kind: "group" }, [], [], new Set())).toBeNull();
    expect(pickGroupImage({ id: "S", kind: "solo" }, [], [], new Set())).toBeNull();
  });
  it("соло: перша учасниця з фото, чужі учасниці й альбоми ігноруються", () => {
    const ms = [mem("a", "OTHER", "other.webp"), mem("b", "S", null), mem("c", "S", "c.webp")];
    expect(pickGroupImage({ id: "S", kind: "solo" }, ms, [alb("x", "S", 2025, "cover.webp")], new Set())).toBe("c.webp");
  });
  it("гурт: альбоми інших гуртів не беруться; без власних -> найновіша в каталозі", () => {
    const albums = [alb("a", "OTHER", 2030, "other.webp"), alb("b", "G", 2020, "b.webp"), alb("c", "G", 2022, "c.webp")];
    expect(pickGroupImage({ id: "G", kind: "group" }, [], albums, new Set())).toBe("c.webp");
  });
  it("власний альбом без обкладинки не дає зображення; власний з обкладинкою має перевагу над новішим", () => {
    const albums = [alb("old", "G", 2020, "old.webp"), alb("new", "G", 2025, "new.webp"), alb("nc", "G", 2026, null)];
    expect(pickGroupImage({ id: "G", kind: "group" }, [], albums, new Set(["nc"]))).toBe("new.webp");
    expect(pickGroupImage({ id: "G", kind: "group" }, [], albums, new Set(["old"]))).toBe("old.webp");
  });
  it("альбоми без року/дати: порядок не падає, рік важливіший", () => {
    const albums = [alb("n", "G", null, "n.webp"), alb("y", "G", 2000, "y.webp")];
    expect(pickGroupImage({ id: "G", kind: "group" }, [], albums, new Set())).toBe("y.webp");
    expect(pickGroupImage({ id: "G", kind: "group" }, [], [alb("n", "G", null, "n.webp")], new Set())).toBe("n.webp");
  });
  it("не мутує вхідний масив альбомів", () => {
    const albums = [alb("a", "G", 2020, "a"), alb("b", "G", 2025, "b")];
    const copy = [...albums];
    pickGroupImage({ id: "G", kind: "group" }, [], albums, new Set());
    expect(albums).toEqual(copy);
  });
});

describe("compareGroupTiles edge", () => {
  it("більше have першим; рівні -> назва uk; рівні -> id", () => {
    const sorted = [tile("3", "Б", 5), tile("2", "А", 5), tile("1", "А", 5), tile("4", "Я", 9)].sort(compareGroupTiles);
    expect(sorted.map((t) => t.id)).toEqual(["4", "1", "2", "3"]);
  });
  it("«лише в дорозі» в кінці навіть при більшому have", () => {
    const sorted = [tile("1", "А", 0, true), tile("2", "Б", 1)].sort(compareGroupTiles);
    expect(sorted.map((t) => t.id)).toEqual(["2", "1"]);
  });
  it("кирилична сортировка: «І» після «Е»", () => {
    expect(compareGroupTiles(tile("1", "Ірина", 1), tile("2", "Єва", 1))).toBeGreaterThan(0);
  });
  it("один і той самий -> 0", () => {
    expect(compareGroupTiles(tile("1", "А", 1), tile("1", "А", 1))).toBe(0);
  });
});

describe("buildMyGroups edge", () => {
  const base = { groups: [], members: [], albums: [], facetGroups: [], albumStats: [] };
  it("порожні дані", () => {
    expect(buildMyGroups(base)).toEqual([]);
  });
  it("гурт з фасетів, якого немає в каталозі, пропускається", () => {
    expect(buildMyGroups({ ...base, facetGroups: [{ id: "X", name: "X" }] })).toEqual([]);
  });
  it("лише shipping -> have 0, onlyShipping", () => {
    const t = buildMyGroups({ ...base, groups: [g("G", "G")], facetGroups: [{ id: "G", name: "G" }] });
    expect(t[0]).toMatchObject({ have: 0, onlyShipping: true });
  });
  it("статистика гурту, якого немає у фасетах, не створює плитку", () => {
    const t = buildMyGroups({ ...base, groups: [g("G", "G")], albumStats: [{ group_id: "G", album_id: null, cards: 4 }] });
    expect(t).toEqual([]);
  });
  it("сума по кількох рядках, «Без альбому» (album_id null) рахується, але не дає власний альбом", () => {
    const t = buildMyGroups({
      ...base,
      groups: [g("G", "G")],
      albums: [alb("a", "G", 2025, "a.webp"), alb("b", "G", 2020, "b.webp")],
      facetGroups: [{ id: "G", name: "G" }],
      albumStats: [
        { group_id: "G", album_id: null, cards: 2 },
        { group_id: "G", album_id: "b", cards: 3 },
      ],
    });
    expect(t[0]).toMatchObject({ have: 5, onlyShipping: false, image_path: "b.webp" });
  });
  it("соло-плитка бере фото учасниці; порядок за кількістю з тай-брейком", () => {
    const t = buildMyGroups({
      ...base,
      groups: [g("A", "Аа"), g("B", "Бб"), g("S", "Соло", "solo")],
      members: [mem("m", "S", "m.webp")],
      facetGroups: [{ id: "B", name: "Бб" }, { id: "A", name: "Аа" }, { id: "S", name: "Соло" }],
      albumStats: [
        { group_id: "A", album_id: null, cards: 2 },
        { group_id: "B", album_id: null, cards: 2 },
        { group_id: "S", album_id: null, cards: 7 },
      ],
    });
    expect(t.map((x) => x.id)).toEqual(["S", "A", "B"]);
    expect(t[0]).toMatchObject({ kind: "solo", image_path: "m.webp" });
  });
});
