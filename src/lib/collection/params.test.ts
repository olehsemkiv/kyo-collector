import { describe, expect, it } from "vitest";
import {
  buildCollectionHref,
  filtersFromFormData,
  hasActiveFilters,
  parseCollectionParams,
  sanitizeCollectionFilters,
  type CollectionFilters,
  type RawSearchParams,
} from "./params";

const G = "11111111-1111-4111-8111-111111111111";
const M = "22222222-2222-4222-8222-222222222222";
const A = "33333333-3333-4333-8333-333333333333";
const T1 = "44444444-4444-4444-8444-444444444444";
const T2 = "55555555-5555-4555-8555-555555555555";

const DEFAULTS: CollectionFilters = {
  groupId: null,
  memberId: null,
  albumId: null,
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

  it("group: не uuid -> null, регістр -> lowercase, масив -> перший", () => {
    for (const bad of ["abc", "' or 1=1", ""]) {
      expect(parseCollectionParams({ group: bad }).groupId).toBeNull();
    }
    expect(parseCollectionParams({ group: G.toUpperCase() }).groupId).toBe(G);
    expect(parseCollectionParams({ group: [G, "x"] }).groupId).toBe(G);
  });

  it("member/album без group відкидаються", () => {
    const r = parseCollectionParams({ member: M, album: A });
    expect(r.memberId).toBeNull();
    expect(r.albumId).toBeNull();
    const r2 = parseCollectionParams({ group: G, member: M, album: A });
    expect(r2.memberId).toBe(M);
    expect(r2.albumId).toBe(A);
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
    groupIds: new Set([G]),
    selected: { members: [{ id: M }], albums: [{ id: A }] },
    tagIds: new Set([T1]),
  };

  it("неіснуюча група -> group/member/album null", () => {
    const f = { ...DEFAULTS, groupId: T2, memberId: M, albumId: A };
    const r = sanitizeCollectionFilters(f, { ...known, selected: null });
    expect([r.groupId, r.memberId, r.albumId]).toEqual([null, null, null]);
  });

  it("учасниця з іншої групи -> null, альбом лишається", () => {
    const f = { ...DEFAULTS, groupId: G, memberId: T2, albumId: A };
    const r = sanitizeCollectionFilters(f, known);
    expect(r.memberId).toBeNull();
    expect(r.albumId).toBe(A);
  });

  it("невідомий тег відкидається", () => {
    const r = sanitizeCollectionFilters({ ...DEFAULTS, tagIds: [T1, T2] }, known);
    expect(r.tagIds).toEqual([T1]);
  });
});

describe("buildCollectionHref", () => {
  it("дефолти -> basePath", () => {
    expect(buildCollectionHref("/cards", DEFAULTS)).toBe("/cards");
  });

  it("канонічний порядок і кодування", () => {
    const f: CollectionFilters = {
      groupId: G,
      memberId: M,
      albumId: A,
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

  it("patch groupId скидає member, album, page", () => {
    const f = { ...DEFAULTS, groupId: G, memberId: M, albumId: A, page: 3 };
    expect(buildCollectionHref("/cards", f, { groupId: T2 })).toBe(`/cards?group=${T2}`);
    expect(buildCollectionHref("/cards", f, { groupId: null })).toBe("/cards");
  });

  it("patch page зберігає решту", () => {
    const f = { ...DEFAULTS, groupId: G, q: "x" };
    expect(buildCollectionHref("/cards", f, { page: 3 })).toBe(`/cards?group=${G}&q=x&page=3`);
  });

  it("patch tagIds скидає page", () => {
    const f = { ...DEFAULTS, page: 4 };
    expect(buildCollectionHref("/cards", f, { tagIds: [T1] })).toBe(`/cards?tag=${T1}`);
  });
});

describe("hasActiveFilters", () => {
  it("sort/page не рахуються", () => {
    expect(hasActiveFilters({ ...DEFAULTS, sort: "qty", page: 2 })).toBe(false);
  });
  it("будь-який фільтр", () => {
    expect(hasActiveFilters({ ...DEFAULTS, groupId: G })).toBe(true);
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
    expect(f).toEqual({ ...DEFAULTS, groupId: G, tagIds: [T1, T2], q: "abc" });
  });
});

describe("status (таб колекції)", () => {
  it("за замовчуванням owned", () => {
    expect(parseCollectionParams({}).status).toBe("owned");
  });
  it("відомі значення приймаються, невідомі -> owned", () => {
    for (const s of ["have", "shipping", "wishlist"] as const) {
      expect(parseCollectionParams({ status: s }).status).toBe(s);
    }
    for (const bad of ["foo", "HAVE", "", "have,wishlist", "have)", "owned"]) {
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
