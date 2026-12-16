import { describe, expect, it } from "vitest";
import type { Group, Member } from "@/lib/types/catalog";
import { buildMyGroups, compareGroupTiles } from "./my-groups";

const g = (id: string, name: string, kind: "group" | "solo" = "group"): Group => ({
  id,
  name,
  kind,
  created_by: null,
  created_at: "",
});
const mem = (id: string, group_id: string, photo: string | null): Member => ({
  id,
  group_id,
  name: id,
  photo_path: photo,
  created_by: null,
});

describe("buildMyGroups", () => {
  const groups = [g("a", "Бета"), g("b", "Альфа"), g("c", "Гамма"), g("s", "Соло", "solo")];
  const facetGroups = [{ id: "a", name: "Бета" }, { id: "b", name: "Альфа" }, { id: "c", name: "Гамма" }, { id: "s", name: "Соло" }];
  it("гурт лише з shipping: have 0, onlyShipping, в кінці", () => {
    const tiles = buildMyGroups({
      facetGroups,
      albumStats: [
        { group_id: "a", album_id: null, cards: 5 },
        { group_id: "b", album_id: null, cards: 5 },
        { group_id: "s", album_id: null, cards: 9 },
      ],
      groups,
      members: [mem("m", "s", "p.webp")],
      albums: [],
    });
    expect(tiles.map((t) => t.id)).toEqual(["s", "b", "a", "c"]);
    expect(tiles[3]).toMatchObject({ have: 0, onlyShipping: true });
    expect(tiles[0]).toMatchObject({ kind: "solo", image_path: "p.webp" });
  });
  it("сума have за альбомами групи", () => {
    const tiles = buildMyGroups({
      facetGroups: [{ id: "a", name: "Бета" }],
      albumStats: [{ group_id: "a", album_id: "x", cards: 2 }, { group_id: "a", album_id: null, cards: 3 }],
      groups,
      members: [],
      albums: [],
    });
    expect(tiles[0].have).toBe(5);
  });
  it("гурт, якого немає в каталозі, пропускається", () => {
    const tiles = buildMyGroups({ facetGroups: [{ id: "zzz", name: "?" }], albumStats: [], groups, members: [], albums: [] });
    expect(tiles).toEqual([]);
  });
  it("сортування: have desc -> назва uk -> id", () => {
    const t = (id: string, name: string, have: number) => ({ id, name, kind: "group" as const, have, onlyShipping: have === 0, image_path: null });
    const sorted = [t("2", "Б", 3), t("1", "Б", 3), t("3", "А", 3), t("4", "Я", 7)].sort(compareGroupTiles);
    expect(sorted.map((x) => x.id)).toEqual(["4", "3", "1", "2"]);
  });
});
