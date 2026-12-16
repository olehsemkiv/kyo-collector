import { describe, expect, it } from "vitest";
import type { Album, Group, Member } from "@/lib/types/catalog";
import { bucketSlices, type StatItem } from "./slices";
import { albumCoverMap, groupImageMap, memberPhotoMap, withImages } from "./thumbs";

const g = (id: string, kind: "group" | "solo" = "group"): Group => ({
  id,
  name: id,
  kind,
  created_by: null,
  created_at: "",
});
const alb = (id: string, group_id: string, year: number | null, cover: string | null): Album => ({
  id,
  group_id,
  title: id,
  year,
  release_date: null,
  cover_path: cover,
  created_by: null,
});
const mem = (id: string, group_id: string, photo: string | null): Member => ({
  id,
  group_id,
  name: id,
  photo_path: photo,
  created_by: null,
});
const item = (key: string, cards = 1, kind: StatItem["kind"] = "item"): StatItem => ({
  key,
  label: key,
  cards,
  copies: cards,
  kind,
});

describe("withImages", () => {
  it("item з картою -> шлях, поза картою -> null, none без imagePath", () => {
    const input = [item("a"), item("b"), item("none", 1, "none")];
    const out = withImages(input, new Map([["a", "a.webp"]]));
    expect(out[0].imagePath).toBe("a.webp");
    expect(out[1].imagePath).toBeNull();
    expect("imagePath" in out[2]).toBe(false);
  });
  it("не мутує вхід", () => {
    const input = [item("a")];
    withImages(input, new Map([["a", "x"]]));
    expect("imagePath" in input[0]).toBe(false);
  });
  it("«Інші» без imagePath", () => {
    const items = withImages(
      ["a", "b", "c"].map((k, i) => item(k, 10 - i)),
      new Map([["a", "a.webp"]]),
    );
    const out = bucketSlices(items, { max: 2 });
    const other = out.find((i) => i.kind === "other")!;
    expect("imagePath" in other).toBe(false);
  });
});

describe("albumCoverMap / memberPhotoMap", () => {
  it("id -> шлях або null", () => {
    expect(albumCoverMap([alb("x", "G", 1, "c.webp"), alb("y", "G", 1, null)])).toEqual(
      new Map([["x", "c.webp"], ["y", null]]),
    );
    expect(memberPhotoMap([mem("m", "G", "p.webp")]).get("m")).toBe("p.webp");
  });
});

describe("groupImageMap", () => {
  const albums = [alb("old", "G", 2020, "old.webp"), alb("new", "G", 2025, "new.webp")];
  it("соло — фото учасниці", () => {
    const m = groupImageMap([g("S", "solo")], [mem("m", "S", "p.webp")], [], [
      { group_id: "S" },
    ]);
    expect(m.get("S")).toBe("p.webp");
  });
  it("гурт — найновіший альбом з обкладинкою (власні альбоми пріоритету не мають)", () => {
    const dated = [
      { ...alb("old", "G", 2020, "old.webp"), release_date: "2020-01-01" },
      { ...alb("new", "G", 2025, "new.webp"), release_date: "2025-01-01" },
    ];
    const m = groupImageMap([g("G")], [], dated, [{ group_id: "G" }]);
    expect(m.get("G")).toBe("new.webp");
  });
  it("власне фото гурту має пріоритет над обкладинкою", () => {
    const m = groupImageMap([{ ...g("G"), photo_path: "grp.webp" }], [], albums, [{ group_id: "G" }]);
    expect(m.get("G")).toBe("grp.webp");
  });
  it("без обкладинок — null; групи без рядків не потрапляють у карту", () => {
    const m = groupImageMap([g("G"), g("H")], [], [alb("n", "G", 1, null)], [
      { group_id: "G" },
    ]);
    expect(m.get("G")).toBeNull();
    expect(m.has("H")).toBe(false);
  });
});
