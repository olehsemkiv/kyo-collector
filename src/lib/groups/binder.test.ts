import { describe, expect, it } from "vitest";
import type { GroupCard } from "@/lib/types/card";
import {
  buildAlbumPanel,
  buildAlbumSections,
  buildMemberChips,
  countStatuses,
  filterByMember,
  parseGroupPageParams,
  sanitizeGroupPageParams,
  type AlbumMeta,
} from "./binder";

const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const G = uid(900);

function card(
  n: number,
  o: Partial<{
    album: string | null;
    member: string | null;
    caption: string;
    status: GroupCard["status"];
    albumTitle: string | null;
    tags: string[];
  }> = {},
): GroupCard {
  const memberName = o.member === undefined ? null : o.member;
  return {
    id: uid(n),
    caption: o.caption ?? `c${n}`,
    image_path: "x",
    quantity: 1,
    created_at: "2026-01-01",
    status: o.status ?? "have",
    group: { id: G, name: "G", kind: "group" },
    members: memberName ? [{ id: `m-${memberName}`, name: memberName }] : [],
    album_title: o.albumTitle ?? null,
    album_id: o.album === undefined ? null : o.album,
    tag_ids: o.tags ?? [],
  };
}

const meta = (id: string, title: string, year: number | null, date: string | null, cover: string | null = null): AlbumMeta => ({
  id,
  title,
  year,
  release_date: date,
  cover_path: cover,
});

describe("parseGroupPageParams", () => {
  it("порожнє", () => {
    expect(parseGroupPageParams({})).toEqual({ memberId: null, albumId: null, tagIds: [] });
  });
  it("uuid у нижній регістр, none, сміття", () => {
    const U = uid(1).toUpperCase().replace(/0/g, "A");
    expect(parseGroupPageParams({ member: U }).memberId).toBe(U.toLowerCase());
    expect(parseGroupPageParams({ album: "none" }).albumId).toBe("none");
    expect(parseGroupPageParams({ album: "None" }).albumId).toBeNull();
    expect(parseGroupPageParams({ album: "abc" }).albumId).toBeNull();
    expect(parseGroupPageParams({ member: "none" }).memberId).toBeNull();
  });
  it("масив -> перше значення; не кидає на __proto__", () => {
    expect(parseGroupPageParams({ member: [uid(1), uid(2)] }).memberId).toBe(uid(1));
    expect(parseGroupPageParams({ member: [] }).memberId).toBeNull();
    expect(() => parseGroupPageParams(JSON.parse('{"__proto__":"x"}'))).not.toThrow();
  });
});

describe("parseGroupPageParams: tag", () => {
  const T1 = uid(501);
  const T2 = uid(502);
  it("усі валідні uuid, нижній регістр, без дублікатів", () => {
    expect(parseGroupPageParams({ tag: [T1, "x", T2.toUpperCase(), T1] }).tagIds).toEqual([T1, T2]);
    expect(parseGroupPageParams({ tag: T1 }).tagIds).toEqual([T1]);
  });
  it("сміття -> []; ліміт 20", () => {
    expect(parseGroupPageParams({ tag: ["", "none", "' or 1=1"] }).tagIds).toEqual([]);
    const many = Array.from({ length: 30 }, (_, i) => uid(600 + i));
    expect(parseGroupPageParams({ tag: many }).tagIds).toHaveLength(20);
  });
  it("album=none разом з тегами", () => {
    expect(parseGroupPageParams({ album: "none", tag: T1 })).toEqual({ memberId: null, albumId: "none", tagIds: [T1] });
  });
  it("sanitize лишає лише відомі теги", () => {
    const known = { memberIds: new Set<string>(), albumIds: new Set<string>(), tagIds: new Set([T1]), hasNoAlbum: true, isSolo: false };
    expect(sanitizeGroupPageParams({ memberId: null, albumId: "none", tagIds: [T1, T2] }, known)).toEqual({
      memberId: null,
      albumId: "none",
      tagIds: [T1],
    });
  });
});

describe("sanitizeGroupPageParams", () => {
  const known = { memberIds: new Set([uid(1)]), albumIds: new Set([uid(2)]), tagIds: new Set<string>(), hasNoAlbum: false, isSolo: false };
  it("невідомі -> null", () => {
    expect(sanitizeGroupPageParams({ memberId: uid(5), albumId: uid(6), tagIds: [] }, known)).toEqual({ memberId: null, albumId: null, tagIds: [] });
  });
  it("відомі лишаються", () => {
    expect(sanitizeGroupPageParams({ memberId: uid(1), albumId: uid(2), tagIds: [] }, known)).toEqual({ memberId: uid(1), albumId: uid(2), tagIds: [] });
  });
  it("none лише якщо є картки без альбому", () => {
    expect(sanitizeGroupPageParams({ memberId: null, albumId: "none", tagIds: [] }, known).albumId).toBeNull();
    expect(sanitizeGroupPageParams({ memberId: null, albumId: "none", tagIds: [] }, { ...known, hasNoAlbum: true }).albumId).toBe("none");
  });
  it("соло ігнорує учасницю", () => {
    expect(sanitizeGroupPageParams({ memberId: uid(1), albumId: null, tagIds: [] }, { ...known, isSolo: true }).memberId).toBeNull();
  });
});

describe("filterByMember / countStatuses", () => {
  const cards = [card(1, { member: "A" }), card(2, { member: "B" }), card(3)];
  it("null -> усі", () => expect(filterByMember(cards, null)).toHaveLength(3));
  it("учасниця без «Уся група»", () => {
    expect(filterByMember(cards, "m-A").map((c) => c.id)).toEqual([uid(1)]);
  });
  it("рахує have і shipping, ігнорує wishlist", () => {
    const c = [card(1), card(2, { status: "shipping" }), card(3, { status: "shipping" }), card(4, { status: "wishlist" })];
    expect(countStatuses(c)).toEqual({ have: 1, shipping: 2 });
  });
});

describe("buildAlbumSections", () => {
  const A1 = uid(101);
  const A2 = uid(102);
  const A3 = uid(103);
  const m = new Map([
    [A1, meta(A1, "May", 2024, "2024-05-01", "c1")],
    [A2, meta(A2, "Nov", 2024, "2024-11-20")],
    [A3, meta(A3, "Old", 2023, null)],
  ]);
  it("порядок: «Інше» першою, далі нові -> старі", () => {
    const cards = [card(1, { album: A3 }), card(2), card(3, { album: A1 }), card(4, { album: A2 })];
    expect(buildAlbumSections(cards, m).map((s) => s.key)).toEqual(["none", A2, A1, A3]);
  });
  it("альбом без року — після альбомів з роком", () => {
    const X = uid(104);
    const mm = new Map(m).set(X, meta(X, "NoYear", null, null));
    const keys = buildAlbumSections([card(1, { album: X }), card(2, { album: A3 })], mm).map((s) => s.key);
    expect(keys).toEqual([A3, X]);
  });
  it("порядок карток у секції: учасниці, потім «Уся група»; caption uk; id", () => {
    const cards = [
      card(1, { album: A1, member: null, caption: "z" }),
      card(2, { album: A1, member: "Б" }),
      card(3, { album: A1, member: "А", caption: "А" }),
      card(5, { album: A1, member: "А", caption: "Є" }),
      card(4, { album: A1, member: "А", caption: "Д" }),
    ];
    const s = buildAlbumSections(cards, m)[0];
    expect(s.cards.map((c) => c.id)).toEqual([uid(3), uid(4), uid(5), uid(2), uid(1)].map((x) => x));
  });
  it("однакові підписи — за id", () => {
    const cards = [card(8, { album: A1, caption: "x" }), card(7, { album: A1, caption: "x" })];
    expect(buildAlbumSections(cards, m)[0].cards.map((c) => c.id)).toEqual([uid(7), uid(8)]);
  });
  it("альбом без метаданих — секція з album_title без обкладинки, після «Інше»", () => {
    const U = uid(150);
    const s = buildAlbumSections([card(1), card(2, { album: U, albumTitle: "Лише в картці" })], new Map());
    expect(s.map((x) => x.key)).toEqual(["none", U]);
    expect(s[1].album).toEqual({ id: U, title: "Лише в картці", year: null, cover_path: null });
  });
  it("порожній вхід", () => expect(buildAlbumSections([], m)).toEqual([]));
  it("have/shipping секції", () => {
    const s = buildAlbumSections([card(1, { album: A1 }), card(2, { album: A1, status: "shipping" })], m);
    expect([s[0].have, s[0].shipping]).toEqual([1, 1]);
  });
});

describe("buildAlbumPanel", () => {
  const A1 = uid(101);
  const A2 = uid(102);
  const m = new Map([
    [A1, meta(A1, "A", 2024, "2024-01-01")],
    [A2, meta(A2, "B", 2025, null)],
    [uid(103), meta(uid(103), "Порожній", 2026, null)],
  ]);
  const all = [card(1, { album: A1, member: "X" }), card(2, { album: A2, member: "Y" })];
  it("лише альбоми з карток, новіші першими", () => {
    expect(buildAlbumPanel(all, all, m).map((p) => p.key)).toEqual([A2, A1]);
  });
  it("альбом без карток учасниці — 0 і dimmed", () => {
    const p = buildAlbumPanel(all, filterByMember(all, "m-X"), m);
    expect(p.find((x) => x.key === A2)).toMatchObject({ have: 0, dimmed: true });
    expect(p.find((x) => x.key === A1)).toMatchObject({ have: 1, dimmed: false });
  });
  it("«Інше» лише за наявності", () => {
    expect(buildAlbumPanel(all, all, m).some((p) => p.key === "none")).toBe(false);
    const withNone = [...all, card(3)];
    const p = buildAlbumPanel(withNone, withNone, m);
    expect(p[0].key).toBe("none");
  });
});

describe("buildMemberChips", () => {
  it("лише учасниці з карток, uk-порядок, have без shipping", () => {
    const cards = [
      card(1, { member: "Яна" }),
      card(2, { member: "Аня", status: "shipping" }),
      card(3, { member: "Аня" }),
      card(4, { member: "Аня" }),
      card(5),
    ];
    const chips = buildMemberChips(cards, [{ id: "m-Аня", photo_path: "p" }, { id: "m-Нема", photo_path: "q" }]);
    expect(chips.map((c) => [c.name, c.have, c.photo_path])).toEqual([
      ["Аня", 2, "p"],
      ["Яна", 1, null],
    ]);
  });
});
