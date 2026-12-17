import { describe, expect, it } from "vitest";
import {
  buildCollectionHref,
  filtersFromFormData,
  collectionGroupHref,
  hasActiveFilters,
  parseCollectionParams,
  resetFilters,
  sanitizeCollectionFilters,
  withoutGroups,
  type CollectionFilters,
  type RawSearchParams,
} from "./params";

const G = "11111111-1111-4111-8111-111111111111";
const M = "22222222-2222-4222-8222-222222222222";
const M2 = "77777777-7777-4777-8777-777777777777";
const A = "33333333-3333-4333-8333-333333333333";
const G2 = "66666666-6666-4666-8666-666666666666";
const T1 = "44444444-4444-4444-8444-444444444444";
const T2 = "55555555-5555-4555-8555-555555555555";

const DEFAULTS: CollectionFilters = {
  groupIds: [],
  memberIds: [],
  albumIds: [],
  noAlbumGroupIds: [],
  tagIds: [],
  q: null,
  dup: false,
  status: "owned",
  sort: "new",
  page: 1,
};

describe("parseCollectionParams", () => {
  it("порожній об'єкт -> дефолти", () => {
    expect(parseCollectionParams({})).toEqual(DEFAULTS);
  });

  it("group: не uuid -> [], регістр -> lowercase, сміття в масиві відкидається", () => {
    for (const bad of ["abc", "' or 1=1", ""]) {
      expect(parseCollectionParams({ group: bad }).groupIds).toEqual([]);
    }
    expect(parseCollectionParams({ group: G.toUpperCase() }).groupIds).toEqual([G]);
    expect(parseCollectionParams({ group: [G, "x"] }).groupIds).toEqual([G]);
  });

  it("group: кілька значень, без дублікатів, ліміт 20", () => {
    expect(parseCollectionParams({ group: [G, G2, G.toUpperCase()] }).groupIds).toEqual([G, G2]);
    const many = Array.from(
      { length: 25 },
      (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    );
    expect(parseCollectionParams({ group: many, member: many, album: many })).toMatchObject({
      groupIds: many.slice(0, 20),
      memberIds: many.slice(0, 20),
      albumIds: many.slice(0, 20),
    });
  });

  it("member/album без group відкидаються", () => {
    const r = parseCollectionParams({ member: M, album: A });
    expect(r.memberIds).toEqual([]);
    expect(r.albumIds).toEqual([]);
    const r2 = parseCollectionParams({ group: G, member: M, album: A });
    expect(r2.memberIds).toEqual([M]);
    expect(r2.albumIds).toEqual([A]);
  });

  it("старий одиночний URL -> масиви з одного елемента", () => {
    const r = parseCollectionParams({ group: G, member: M, album: A });
    expect([r.groupIds, r.memberIds, r.albumIds]).toEqual([[G], [M], [A]]);
  });

  it("tag: рядок, масив зі сміттям і дублікатами, ліміт 20", () => {
    expect(parseCollectionParams({ tag: T1 }).tagIds).toEqual([T1]);
    expect(
      parseCollectionParams({ tag: [T1, "x", T1.toUpperCase(), T2, ""] }).tagIds,
    ).toEqual([T1, T2]);
    const many = Array.from(
      { length: 25 },
      (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    );
    expect(parseCollectionParams({ tag: many }).tagIds).toHaveLength(20);
  });

  it("q: нормалізація, null, обрізання по code points, видалення *", () => {
    expect(parseCollectionParams({ q: "  Winter   POB " }).q).toBe("Winter POB");
    expect(parseCollectionParams({ q: "   " }).q).toBeNull();
    const long = parseCollectionParams({ q: "😀".repeat(150) }).q!;
    expect([...long]).toHaveLength(100);
    expect(long).toBe("😀".repeat(100));
    expect(parseCollectionParams({ q: "50%*off" }).q).toBe("50%off");
  });

  it("q: NUL видаляється", () => {
    expect(parseCollectionParams({ q: "a\u0000b" }).q).toBe("ab");
    expect(parseCollectionParams({ q: "\u0000" }).q).toBeNull();
  });

  it("dup: лише перше значення '1'", () => {
    expect(parseCollectionParams({ dup: "1" }).dup).toBe(true);
    for (const v of ["true", "0", ["0", "1"]]) {
      expect(parseCollectionParams({ dup: v }).dup).toBe(false);
    }
  });

  it("sort", () => {
    for (const s of ["new", "old", "caption", "group", "qty"]) {
      expect(parseCollectionParams({ sort: s }).sort).toBe(s);
    }
    for (const s of ["NEW", "random", ""]) {
      expect(parseCollectionParams({ sort: s }).sort).toBe("new");
    }
  });

  it("page", () => {
    expect(parseCollectionParams({ page: "2" }).page).toBe(2);
    for (const p of ["0", "-1", "1.5", "abc", "1e3", "999999", "", "10001"]) {
      expect(parseCollectionParams({ page: p }).page).toBe(1);
    }
    expect(parseCollectionParams({ page: "10000" }).page).toBe(10000);
  });

  it("невідомі ключі ігноруються", () => {
    const raw = JSON.parse('{"foo":"1","__proto__":"x"}') as RawSearchParams;
    expect(() => parseCollectionParams(raw)).not.toThrow();
    expect(parseCollectionParams(raw)).toEqual(DEFAULTS);
  });
});

describe("sanitizeCollectionFilters", () => {
  const known = {
    groupIds: new Set([G, G2]),
    members: [
      { id: M, group_id: G },
      { id: M2, group_id: G2 },
    ],
    albums: [{ id: A, group_id: G }],
    tagIds: new Set([T1]),
  };

  it("невідомий гурт відкидається разом з його учасницями й альбомами", () => {
    const f = { ...DEFAULTS, groupIds: [T2], memberIds: [M], albumIds: [A] };
    const r = sanitizeCollectionFilters(f, known);
    expect([r.groupIds, r.memberIds, r.albumIds]).toEqual([[], [], []]);
  });

  it("учасниця чужого (невибраного) гурту відкидається, альбом лишається", () => {
    const f = { ...DEFAULTS, groupIds: [G], memberIds: [M2, M], albumIds: [A] };
    const r = sanitizeCollectionFilters(f, known);
    expect(r.memberIds).toEqual([M]);
    expect(r.albumIds).toEqual([A]);
  });

  it("невідома учасниця відкидається, відомі гурти лишаються", () => {
    const r = sanitizeCollectionFilters(
      { ...DEFAULTS, groupIds: [G, T2], memberIds: [T1] },
      known,
    );
    expect(r.groupIds).toEqual([G]);
    expect(r.memberIds).toEqual([]);
  });

  it("невідомий тег відкидається", () => {
    const r = sanitizeCollectionFilters({ ...DEFAULTS, tagIds: [T1, T2] }, known);
    expect(r.tagIds).toEqual([T1]);
  });
});

describe("withoutGroups", () => {
  const owner = {
    memberGroup: new Map([
      [M, G],
      [M2, G2],
    ]),
    albumGroup: new Map([[A, G2]]),
  };
  const f = { ...DEFAULTS, groupIds: [G, G2], memberIds: [M, M2], albumIds: [A], q: "x", page: 3 };

  it("прибирає гурт разом з його учасницями й альбомами, чужі лишає, page -> 1", () => {
    const r = withoutGroups(f, [G], owner);
    expect([r.groupIds, r.memberIds, r.albumIds]).toEqual([[G2], [M2], [A]]);
    expect(r.q).toBe("x");
    expect(r.page).toBe(1);
    const r2 = withoutGroups(f, [G2], owner);
    expect([r2.groupIds, r2.memberIds, r2.albumIds]).toEqual([[G], [M], []]);
  });

  it("останній гурт знято -> учасниць і альбомів немає", () => {
    const r = withoutGroups({ ...f, groupIds: [G] }, [G], owner);
    expect([r.groupIds, r.memberIds, r.albumIds]).toEqual([[], [], []]);
  });

  it("не мутує вхід", () => {
    withoutGroups(f, [G], owner);
    expect(f.groupIds).toEqual([G, G2]);
  });
});

describe("buildCollectionHref", () => {
  it("дефолти -> basePath", () => {
    expect(buildCollectionHref("/cards", DEFAULTS)).toBe("/cards");
  });

  it("канонічний порядок і кодування (round-trip)", () => {
    const f: CollectionFilters = {
      groupIds: [G],
      memberIds: [M],
      albumIds: [A],
      noAlbumGroupIds: [],
      tagIds: [T1, T2],
      q: "а b&c#d",
      dup: true,
      status: "owned",
      sort: "group",
      page: 3,
    };
    const href = buildCollectionHref("/cards", f);
    const keys = [...new URL(href, "http://x").searchParams.keys()];
    expect(keys).toEqual(["group", "member", "album", "tag", "tag", "q", "dup", "sort", "page"]);
    expect(href).not.toContain("&c#");
    const sp = new URL(href, "http://x").searchParams;
    const raw: RawSearchParams = {};
    for (const k of new Set(sp.keys())) raw[k] = sp.getAll(k);
    expect(parseCollectionParams(raw)).toEqual(f);
  });

  it("повторювані параметри, кожен тип відсортований, порожні не пишуться", () => {
    const f = { ...DEFAULTS, groupIds: [G2, G], memberIds: [M2, M], albumIds: [A] };
    const sp = new URL(buildCollectionHref("/cards", f), "http://x").searchParams;
    expect(sp.getAll("group")).toEqual([G, G2]);
    expect(sp.getAll("member")).toEqual([M, M2]);
    expect(sp.getAll("album")).toEqual([A]);
    expect(buildCollectionHref("/cards", { ...DEFAULTS, groupIds: [G] })).toBe(`/cards?group=${G}`);
  });

  it("member/album без гурту не пишуться", () => {
    expect(buildCollectionHref("/cards", { ...DEFAULTS, memberIds: [M], albumIds: [A] })).toBe("/cards");
  });

  it("round-trip з кількома гуртами", () => {
    const f = { ...DEFAULTS, groupIds: [G, G2], memberIds: [M, M2], albumIds: [A], page: 2 };
    const sp = new URL(buildCollectionHref("/cards", f), "http://x").searchParams;
    const raw: RawSearchParams = {};
    for (const k of new Set(sp.keys())) raw[k] = sp.getAll(k);
    expect(parseCollectionParams(raw)).toEqual(f);
  });

  it("patch groupIds більше не скидає учасниць, але скидає page", () => {
    const f = { ...DEFAULTS, groupIds: [G], memberIds: [M], albumIds: [A], page: 3 };
    expect(buildCollectionHref("/cards", f, { groupIds: [G, G2] })).toBe(
      `/cards?group=${G}&group=${G2}&member=${M}&album=${A}`,
    );
    expect(buildCollectionHref("/cards", f, { groupIds: [] })).toBe("/cards");
  });

  it("patch page зберігає решту", () => {
    const f = { ...DEFAULTS, groupIds: [G], q: "x" };
    expect(buildCollectionHref("/cards", f, { page: 3 })).toBe(`/cards?group=${G}&q=x&page=3`);
  });

  it("patch масиву скидає page", () => {
    const f = { ...DEFAULTS, page: 4 };
    expect(buildCollectionHref("/cards", f, { tagIds: [T1] })).toBe(`/cards?tag=${T1}`);
    expect(buildCollectionHref("/cards", { ...f, groupIds: [G] }, { memberIds: [M] })).toBe(
      `/cards?group=${G}&member=${M}`,
    );
  });
});

describe("collectionGroupHref", () => {
  it("гурт для /cards, /catalog, /u/x/collection", () => {
    expect(collectionGroupHref("/cards", G)).toBe(`/cards?group=${G}`);
    expect(collectionGroupHref("/catalog", G)).toBe(`/catalog?group=${G}`);
    expect(collectionGroupHref("/u/ann/collection", G)).toBe(`/u/ann/collection?group=${G}`);
  });
  it("учасниця, альбом, статус", () => {
    expect(collectionGroupHref("/cards", G, { memberId: M, albumId: A })).toBe(
      `/cards?group=${G}&member=${M}&album=${A}`,
    );
    expect(collectionGroupHref("/cards", G, { status: "wishlist" })).toBe(`/cards?group=${G}&status=wishlist`);
    expect(collectionGroupHref("/cards", G, { memberId: null, albumId: null })).toBe(`/cards?group=${G}`);
  });
});

describe("hasActiveFilters", () => {
  it("sort/page не рахуються", () => {
    expect(hasActiveFilters({ ...DEFAULTS, sort: "qty", page: 2 })).toBe(false);
  });
  it("будь-який фільтр", () => {
    expect(hasActiveFilters({ ...DEFAULTS, groupIds: [G] })).toBe(true);
    expect(hasActiveFilters({ ...DEFAULTS, memberIds: [M] })).toBe(true);
    expect(hasActiveFilters({ ...DEFAULTS, albumIds: [A] })).toBe(true);
    expect(hasActiveFilters({ ...DEFAULTS, tagIds: [T1] })).toBe(true);
    expect(hasActiveFilters({ ...DEFAULTS, q: "a" })).toBe(true);
    expect(hasActiveFilters({ ...DEFAULTS, dup: true })).toBe(true);
  });
});

describe("filtersFromFormData", () => {
  it("збирає теги й ігнорує порожні поля", () => {
    const fd = new FormData();
    fd.set("group", G);
    fd.set("member", "");
    fd.append("tag", T1);
    fd.append("tag", T2);
    fd.set("q", " abc ");
    const f = filtersFromFormData(fd);
    expect(f).toEqual({ ...DEFAULTS, groupIds: [G], tagIds: [T1, T2], q: "abc" });
  });

  it("кілька group/member/album", () => {
    const fd = new FormData();
    fd.append("group", G);
    fd.append("group", G2);
    fd.append("member", M);
    fd.append("member", M2);
    fd.append("album", A);
    const f = filtersFromFormData(fd);
    expect([f.groupIds, f.memberIds, f.albumIds]).toEqual([[G, G2], [M, M2], [A]]);
  });
});

describe("resetFilters", () => {
  it("скидає все, зберігає статус", () => {
    const f = { ...DEFAULTS, groupIds: [G], memberIds: [M], q: "x", status: "shipping" as const, page: 2 };
    expect(resetFilters(f)).toEqual({ ...DEFAULTS, status: "shipping" });
  });
});

describe("status (таб колекції)", () => {
  it("за замовчуванням owned", () => {
    expect(parseCollectionParams({}).status).toBe("owned");
  });
  it("відомі значення приймаються, невідомі -> owned; старе ?status=have -> owned («Мої»)", () => {
    for (const s of ["shipping", "wishlist"] as const) {
      expect(parseCollectionParams({ status: s }).status).toBe(s);
    }
    for (const bad of ["foo", "HAVE", "", "have,wishlist", "have)", "owned", "have"]) {
      expect(parseCollectionParams({ status: bad }).status, bad).toBe("owned");
    }
    expect(parseCollectionParams({ status: ["wishlist", "have"] }).status).toBe("wishlist");
  });
  it("buildCollectionHref не пише status=owned, round-trip для інших", () => {
    const f = parseCollectionParams({});
    expect(buildCollectionHref("/cards", f)).toBe("/cards");
    const w = { ...f, status: "wishlist" as const };
    const href = buildCollectionHref("/cards", w);
    expect(href).toBe("/cards?status=wishlist");
    const back = parseCollectionParams(Object.fromEntries(new URL(href, "http://x").searchParams));
    expect(back).toEqual(w);
  });
  it("зміна status скидає page", () => {
    const f = { ...parseCollectionParams({}), page: 3 };
    expect(buildCollectionHref("/cards", f, { status: "shipping" })).toBe("/cards?status=shipping");
  });
  it("filtersFromFormData зберігає status, hasActiveFilters його ігнорує", () => {
    const fd = new FormData();
    fd.set("status", "wishlist");
    const f = filtersFromFormData(fd);
    expect(f.status).toBe("wishlist");
    expect(hasActiveFilters(f)).toBe(false);
  });
});
