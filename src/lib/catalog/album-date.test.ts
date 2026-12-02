import { describe, expect, it } from "vitest";
import { albumYearLabel, compareAlbumsByRelease } from "./album-date";

const al = (id: string, year: number | null, release_date: string | null, title = id) => ({
  id,
  title,
  year,
  release_date,
});

describe("albumYearLabel", () => {
  it("показує лише рік", () => {
    expect(albumYearLabel({ year: 2022 })).toBe("2022");
    expect(albumYearLabel({ year: null })).toBe("");
  });
});

describe("compareAlbumsByRelease", () => {
  it("сортує за роком, потім датою, потім без дати, без року в кінці", () => {
    const list = [
      al("a", 2022, null),
      al("b", 2022, "2022-11-01"),
      al("c", 2022, "2022-03-12"),
      al("d", 2023, null),
      al("e", null, null),
    ];
    const sorted = [...list].sort(compareAlbumsByRelease).map((x) => x.id);
    expect(sorted).toEqual(["d", "b", "c", "a", "e"]);
  });

  it("однакові рік і дата: за назвою (uk), далі за id", () => {
    const x = al("2", 2022, "2022-03-12", "Бета");
    const y = al("1", 2022, "2022-03-12", "Альфа");
    expect([x, y].sort(compareAlbumsByRelease).map((i) => i.title)).toEqual(["Альфа", "Бета"]);
    const p = al("b", 2022, null, "Same");
    const q = al("a", 2022, null, "Same");
    expect([p, q].sort(compareAlbumsByRelease).map((i) => i.id)).toEqual(["a", "b"]);
  });

  it("працює без поля release_date", () => {
    const a = { id: "1", title: "A", year: 2021 };
    const b = { id: "2", title: "B", year: 2022 };
    expect([a, b].sort(compareAlbumsByRelease)[0].id).toBe("2");
  });
});
