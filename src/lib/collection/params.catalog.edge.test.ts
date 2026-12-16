import { describe, expect, it } from "vitest";
import { buildCollectionHref, filtersFromFormData, parseCollectionParams, resetFilters } from "./params";

const G = "11111111-1111-4111-8111-111111111111";
const M = "22222222-2222-4222-8222-222222222222";
const A = "33333333-3333-4333-8333-333333333333";
const T = "44444444-4444-4444-8444-444444444444";
const cat = { mode: "catalog" } as const;

describe("parseCollectionParams catalog (граничні)", () => {
  it("решта фільтрів ідентична колекції", () => {
    const raw = { group: G, member: M, album: A, tag: [T, T.toUpperCase()], q: " ver ", sort: "group", page: "3" };
    const a = parseCollectionParams(raw);
    const b = parseCollectionParams(raw, cat);
    expect(b).toEqual(a);
    expect(b.tagIds).toEqual([T]);
    expect(b.page).toBe(3);
  });
  it("status=all/owned/сміття -> owned", () => {
    for (const s of ["all", "owned", "wishlist", "junk"]) {
      expect(parseCollectionParams({ status: s }, cat).status).toBe("owned");
    }
  });
  it("dup=1 у масиві теж ігнорується", () => {
    expect(parseCollectionParams({ dup: ["1", "1"] }, cat).dup).toBe(false);
  });
  it("sort=qty не ламає, а невалідний -> new", () => {
    expect(parseCollectionParams({ sort: ["qty", "old"] }, cat).sort).toBe("new");
    expect(parseCollectionParams({ sort: "bogus" }, cat).sort).toBe("new");
    expect(parseCollectionParams({ sort: "old" }, cat).sort).toBe("old");
  });
  it("member/album без group відкидаються", () => {
    const f = parseCollectionParams({ member: M, album: A }, cat);
    expect(f.memberIds).toEqual([]);
    expect(f.albumIds).toEqual([]);
  });
  it("q: лише пробіли/зірочки -> null, обрізається до 100", () => {
    expect(parseCollectionParams({ q: " * " }, cat).q).toBeNull();
    expect(parseCollectionParams({ q: "я".repeat(150) }, cat).q).toHaveLength(100);
  });
  it("page: сміття -> 1", () => {
    for (const p of ["0", "-1", "abc", "99999", "1.5"]) expect(parseCollectionParams({ page: p }, cat).page).toBe(1);
  });
  it("порожні params = дефолти", () => {
    expect(parseCollectionParams({}, cat)).toEqual({
      groupIds: [], memberIds: [], albumIds: [], noAlbumGroupIds: [], tagIds: [], q: null,
      dup: false, status: "owned", sort: "new", page: 1,
    });
  });
});

describe("filtersFromFormData з mode (граничні)", () => {
  it("без mode - колекція; з catalog - ігнорує status/dup/qty", () => {
    const fd = new FormData();
    fd.set("status", "wishlist");
    fd.set("dup", "1");
    fd.set("sort", "qty");
    expect(filtersFromFormData(fd)).toMatchObject({ status: "wishlist", dup: true, sort: "qty", page: 1 });
    expect(filtersFromFormData(fd, cat)).toMatchObject({ status: "owned", dup: false, sort: "new", page: 1 });
  });
  it("передає group/member/album/tag/q і скидає page", () => {
    const fd = new FormData();
    fd.set("group", G);
    fd.set("member", M);
    fd.set("album", A);
    fd.append("tag", T);
    fd.set("q", "abc");
    fd.set("page", "5");
    expect(filtersFromFormData(fd, cat)).toMatchObject({ groupIds: [G], memberIds: [M], albumIds: [A], tagIds: [T], q: "abc", page: 1 });
  });
});

describe("href у режимі каталогу", () => {
  it("розпарсені фільтри каталогу не додають status/dup/qty у URL", () => {
    const f = parseCollectionParams({ status: "wishlist", dup: "1", sort: "qty" }, cat);
    expect(buildCollectionHref("/catalog", f)).toBe("/catalog");
  });
  it("resetFilters зберігає таб статусу", () => {
    const f = parseCollectionParams({ status: "wishlist", q: "x" });
    expect(resetFilters(f)).toMatchObject({ status: "wishlist", q: null });
  });
});
