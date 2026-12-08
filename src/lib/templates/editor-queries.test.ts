import { beforeEach, describe, expect, it, vi } from "vitest";

type Call = [string, ...unknown[]];
let calls: Call[];
let pages: { data: unknown[] | null; error: unknown }[];

function chain() {
  const b: Record<string, unknown> = {};
  for (const m of ["select", "eq", "not", "order", "range", "limit", "ilike", "contains"]) {
    b[m] = (...a: unknown[]) => {
      calls.push([m, ...a]);
      return b;
    };
  }
  b.returns = () => Promise.resolve(pages.length > 1 ? pages.shift()! : pages[0]);
  return b;
}
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    from: (t: string) => {
      calls.push(["from", t]);
      return chain();
    },
  }),
}));

import { fetchAlbumCards, fetchGroupAlbumCards, searchCatalogCards, toPicked } from "./editor-queries";

const row = (id: string) => ({
  id,
  caption: id,
  image_path: "p",
  member_ids: [] as string[],
  member_names: null,
  group_id: "g",
  group_name: "G",
  album_id: "a",
  album_title: "A",
});

beforeEach(() => {
  calls = [];
  pages = [{ data: [], error: null }];
});

const filter = { groupId: "", memberId: "", albumId: "", q: "" };

describe("searchCatalogCards", () => {
  it("екранує % _ \\ і залишає , ( ) як є в ilike-шаблоні", async () => {
    await searchCatalogCards({ ...filter, q: "50%_a\\b,(x)" });
    const ilike = calls.find((c) => c[0] === "ilike")!;
    expect(ilike[1]).toBe("caption");
    expect(ilike[2]).toBe("%50\\%\\_a\\\\b,(x)%");
  });
  it("порожній / пробільний запит — без ilike; фільтри лише задані", async () => {
    await searchCatalogCards({ ...filter, q: "   " });
    expect(calls.some((c) => c[0] === "ilike")).toBe(false);
    expect(calls.some((c) => c[0] === "eq")).toBe(false);
    calls = [];
    await searchCatalogCards({ groupId: "g", memberId: "m", albumId: "a", q: " x " });
    expect(calls).toContainEqual(["eq", "group_id", "g"]);
    // Учасниця: і її одиночні картки, і юніти з нею.
    expect(calls).toContainEqual(["contains", "member_ids", ["m"]]);
    expect(calls).toContainEqual(["eq", "album_id", "a"]);
    expect(calls.find((c) => c[0] === "ilike")![2]).toBe("%x%");
    expect(calls).toContainEqual(["limit", 60]);
  });
  it("помилка -> null", async () => {
    pages = [{ data: null, error: { message: "x" } }];
    expect(await searchCatalogCards(filter)).toBeNull();
  });
  it("data null без помилки -> []", async () => {
    pages = [{ data: null, error: null }];
    expect(await searchCatalogCards(filter)).toEqual([]);
  });
});

describe("fetchAlbumCards / fetchGroupAlbumCards", () => {
  it("fetchAlbumCards фільтрує по альбому; помилка -> null", async () => {
    pages = [{ data: [row("1")], error: null }];
    expect(await fetchAlbumCards("al")).toHaveLength(1);
    expect(calls).toContainEqual(["eq", "album_id", "al"]);
    pages = [{ data: null, error: {} }];
    expect(await fetchAlbumCards("al")).toBeNull();
  });
  it("fetchGroupAlbumCards: пагінація по 1000, зупиняється на неповній сторінці", async () => {
    const full = Array.from({ length: 1000 }, (_, i) => row(String(i)));
    pages = [
      { data: full, error: null },
      { data: [row("last")], error: null },
    ];
    const out = await fetchGroupAlbumCards("g");
    expect(out).toHaveLength(1001);
    const ranges = calls.filter((c) => c[0] === "range").map((c) => [c[1], c[2]]);
    expect(ranges).toEqual([
      [0, 999],
      [1000, 1999],
    ]);
    expect(calls).toContainEqual(["not", "album_id", "is", null]);
  });
  it("fetchGroupAlbumCards: помилка на другій сторінці -> null", async () => {
    pages = [
      { data: Array.from({ length: 1000 }, (_, i) => row(String(i))), error: null },
      { data: null, error: {} },
    ];
    expect(await fetchGroupAlbumCards("g")).toBeNull();
  });
});

describe("toPicked", () => {
  it("лишає лише поля PickedCard", () => {
    expect(Object.keys(toPicked(row("1"))).sort()).toEqual(["caption", "id", "image_path", "member_ids", "member_names"]);
  });
});
