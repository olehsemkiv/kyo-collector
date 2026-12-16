import { describe, expect, it } from "vitest";
import { groupImagePath, newestCover } from "./group-image";

const G = "11111111-1111-4111-8111-111111111111";
const al = (id: string, cover: string | null, release: string | null, created: string | null, group = G) => ({
  id,
  group_id: group,
  cover_path: cover,
  release_date: release,
  created_at: created as string,
});

describe("newestCover: порядок", () => {
  it("вхідний порядок не впливає (перестановки дають той самий результат)", () => {
    const a = al("a", "a", "2024-05-01", "2024-01-01");
    const b = al("b", "b", "2024-05-01", "2024-02-01");
    const c = al("c", "c", "2023-05-01", "2025-01-01");
    for (const perm of [[a, b, c], [c, b, a], [b, a, c], [c, a, b]]) expect(newestCover(perm)).toBe("b");
  });
  it("нова дата релізу перемагає пізніший created_at", () => {
    expect(newestCover([al("a", "old", "2020-01-01", "2030-01-01"), al("b", "new", "2024-01-01", "2020-01-01")])).toBe("new");
  });
  it("обидва без дати -> created_at desc; повний збіг -> менший id", () => {
    expect(newestCover([al("a", "a", null, "2024-01-01"), al("b", "b", null, "2024-06-01")])).toBe("b");
    expect(newestCover([al("z", "z", "2024-01-01", "t"), al("y", "y", "2024-01-01", "t")])).toBe("y");
  });
  it("один датований без обкладинки, один без дати з обкладинкою -> другий", () => {
    expect(newestCover([al("a", null, "2030-01-01", "x"), al("b", "b", null, "x")])).toBe("b");
  });
  it("порожній рядок cover_path вважається відсутнім", () => {
    expect(newestCover([al("a", "", "2030-01-01", "x"), al("b", "b", "2000-01-01", "x")])).toBe("b");
  });
  it("null created_at не ламає порівняння", () => {
    expect(newestCover([al("a", "a", null, null), al("b", "b", null, "2024-01-01")])).toBe("b");
  });
  it("порядок дат транзитивний на великому наборі (сортування стабільно детерміноване)", () => {
    const items = Array.from({ length: 30 }, (_, i) =>
      al(`id${i}`, `c${i}`, i % 3 === 0 ? null : `20${10 + (i % 7)}-01-01`, `2024-01-${String((i % 28) + 1).padStart(2, "0")}`),
    );
    const shuffled = [...items].reverse();
    expect(newestCover(items)).toBe(newestCover(shuffled));
  });
});

describe("groupImagePath: соло та гуртові випадки", () => {
  it("соло: фото першої учасниці з фото; учасниці без фото пропускаються; чужий гурт ігнорується", () => {
    const members = [
      { group_id: G, photo_path: null },
      { group_id: "other", photo_path: "x" },
      { group_id: G, photo_path: "m.webp" },
    ];
    expect(groupImagePath({ id: G, kind: "solo", photo_path: null }, members, [])).toBe("m.webp");
  });
  it("соло без фото учасниці НЕ падає на обкладинку альбому", () => {
    expect(groupImagePath({ id: G, kind: "solo", photo_path: null }, [], [al("a", "cov", "2024-01-01", "x")])).toBeNull();
  });
  it("гурт: фото учасниць не використовуються", () => {
    expect(groupImagePath({ id: G, kind: "group", photo_path: null }, [{ group_id: G, photo_path: "m" }], [])).toBeNull();
  });
  it("гурт: порожній photo_path -> fallback на альбом", () => {
    expect(groupImagePath({ id: G, kind: "group", photo_path: "" }, [], [al("a", "cov", "2024-01-01", "x")])).toBe("cov");
  });
  it("не мутує альбоми", () => {
    const albums = [al("a", "a", "2020-01-01", "x"), al("b", "b", "2024-01-01", "x")];
    const copy = albums.map((a) => a.id);
    groupImagePath({ id: G, kind: "group", photo_path: null }, [], albums);
    expect(albums.map((a) => a.id)).toEqual(copy);
  });
});
