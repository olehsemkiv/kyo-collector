import { describe, expect, it } from "vitest";
import { groupImagePath, newestCover } from "./group-image";

const G = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";
const album = (id: string, cover: string | null, release: string | null, created: string, group = G) => ({
  id,
  group_id: group,
  cover_path: cover,
  release_date: release,
  created_at: created,
});

describe("newestCover", () => {
  it("за release_date desc; без обкладинки ігнорується", () => {
    expect(
      newestCover([
        album("a", "old.webp", "2021-01-01", "2020-01-01"),
        album("b", "new.webp", "2024-01-01", "2020-01-01"),
        album("c", null, "2025-01-01", "2020-01-01"),
      ]),
    ).toBe("new.webp");
  });
  it("альбом без дати — після датованих", () => {
    expect(newestCover([album("a", "nodate.webp", null, "2030-01-01"), album("b", "dated.webp", "2000-01-01", "2020-01-01")])).toBe(
      "dated.webp",
    );
  });
  it("рівні дати -> created_at desc, потім id", () => {
    expect(newestCover([album("a", "x.webp", "2024-01-01", "2024-02-01"), album("b", "y.webp", "2024-01-01", "2024-03-01")])).toBe("y.webp");
    expect(newestCover([album("b", "b.webp", null, "2024-01-01"), album("a", "a.webp", null, "2024-01-01")])).toBe("a.webp");
  });
  it("порожньо / без обкладинок -> null; не мутує вхід", () => {
    expect(newestCover([])).toBeNull();
    const input = [album("a", null, null, "x")];
    const copy = [...input];
    expect(newestCover(input)).toBeNull();
    expect(input).toEqual(copy);
  });
});

describe("groupImagePath", () => {
  const members = [
    { group_id: G, photo_path: "solo.webp" },
    { group_id: OTHER, photo_path: "other.webp" },
  ];
  const albums = [album("a", "cover.webp", "2024-01-01", "x"), album("b", "foreign.webp", "2030-01-01", "x", OTHER)];

  it("соло — фото учасниці, photo_path гурту ігнорується", () => {
    expect(groupImagePath({ id: G, kind: "solo", photo_path: "grp.webp" }, members, albums)).toBe("solo.webp");
    expect(groupImagePath({ id: G, kind: "solo", photo_path: null }, [], albums)).toBeNull();
  });
  it("гурт: власне фото має пріоритет", () => {
    expect(groupImagePath({ id: G, kind: "group", photo_path: "grp.webp" }, members, albums)).toBe("grp.webp");
  });
  it("гурт без фото: найновіший альбом свого гурту (чужі ігноруються)", () => {
    expect(groupImagePath({ id: G, kind: "group", photo_path: null }, members, albums)).toBe("cover.webp");
    expect(groupImagePath({ id: G, kind: "group" }, members, [albums[1]])).toBeNull();
  });
});
