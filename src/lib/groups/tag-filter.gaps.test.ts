import { describe, expect, it } from "vitest";
import { NO_ALBUM_LABEL } from "@/lib/catalog/display";
import { collectionGroupHref, MAX_TAG_FILTERS } from "@/lib/collection/params";
import { groupHref } from "@/lib/friends/links";
import type { GroupCard } from "@/lib/types/card";
import {
  buildAlbumPanel,
  buildAlbumSections,
  countStatuses,
  filterByMember,
  parseGroupPageParams,
  sanitizeGroupPageParams,
  type AlbumMeta,
} from "./binder";
import { buildTagChips, filterByTags, toggleTag } from "./tag-filter";

const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const T1 = uid(101);
const T2 = uid(102);
const T3 = uid(103);
const AL1 = uid(201);
const AL2 = uid(202);

function card(
  id: string,
  o: Partial<{ tags: string[]; status: GroupCard["status"]; album: string | null; members: string[] }> = {},
): GroupCard {
  return {
    id,
    caption: id,
    image_path: "x",
    quantity: 1,
    created_at: "2026-01-01",
    status: o.status ?? "have",
    group: { id: "g", name: "G", kind: "group" },
    members: (o.members ?? []).map((m) => ({ id: m, name: m })),
    album_title: null,
    album_id: o.album ?? null,
    tag_ids: o.tags ?? [],
  };
}
const meta = (id: string, year: number | null, date: string | null = null): [string, AlbumMeta] => [
  id,
  { id, title: id, year, release_date: date, cover_path: null },
];

describe("filterByTags: комбінації", () => {
  it("кілька тегів + учасниця + альбом: AND між групами, OR усередині тегів", () => {
    const all = [
      card("1", { tags: [T1], members: ["m1"], album: AL1 }),
      card("2", { tags: [T2], members: ["m1"], album: AL1 }),
      card("3", { tags: [T3], members: ["m1"], album: AL1 }),
      card("4", { tags: [T1], members: ["m2"], album: AL1 }),
      card("5", { tags: [T1], members: ["m1"], album: AL2 }),
      card("6", { tags: [T1, T2], members: ["m1"] }),
    ];
    const f = filterByTags(filterByMember(all, "m1"), [T1, T2]);
    expect(f.map((c) => c.id)).toEqual(["1", "2", "5", "6"]);
    const sections = buildAlbumSections(f, new Map([meta(AL1, 2024), meta(AL2, 2023)]));
    expect(sections.map((s) => [s.key, s.cards.length])).toEqual([["none", 1], [AL1, 2], [AL2, 1]]);
    // фільтр альбому застосовується поверх (як у GroupBinderView)
    expect(sections.filter((s) => s.key === AL1).flatMap((s) => s.cards.map((c) => c.id))).toEqual(["1", "2"]);
  });

  it("дублікати tagIds не множать картки; невідомий тег -> порожньо", () => {
    const cards = [card("1", { tags: [T1] }), card("2", { tags: [T2] })];
    expect(filterByTags(cards, [T1, T1, T1]).map((c) => c.id)).toEqual(["1"]);
    expect(filterByTags(cards, [T3])).toEqual([]);
  });

  it("юніт-картка з кількома вибраними тегами рахується один раз", () => {
    const unit = card("u", { tags: [T1, T2], members: ["m1", "m2", "m3"] });
    const f = filterByTags([unit], [T1, T2]);
    expect(f).toHaveLength(1);
    expect(countStatuses(f)).toEqual({ have: 1, shipping: 0 });
    // юніт потрапляє у вибірку кожної учасниці, але лише один раз у загальній
    expect(filterByTags(filterByMember([unit], "m2"), [T1]).length).toBe(1);
  });

  it("не мутує вхідний масив карток і не змінює порядок", () => {
    const cards = [card("b", { tags: [T1] }), card("a", { tags: [T1] })];
    const copy = [...cards];
    filterByTags(cards, [T1]);
    expect(cards).toEqual(copy);
  });
});

describe("buildTagChips: лічильники", () => {
  const tags = [
    { id: T1, name: "Концерт", is_system: false },
    { id: T2, name: "Журнал", is_system: false },
  ];
  it("юніт з двома тегами дає по 1 на кожен чип; shipping не додає до have", () => {
    const all = [
      card("u", { tags: [T1, T2], members: ["m1", "m2"] }),
      card("s", { tags: [T1], status: "shipping" }),
    ];
    const chips = buildTagChips(all, all, tags);
    expect(chips.find((c) => c.id === T1)).toMatchObject({ have: 1, dimmed: false });
    expect(chips.find((c) => c.id === T2)).toMatchObject({ have: 1, dimmed: false });
  });

  it("лічильники залежать від учасниці й альбому, але не від самих тегів", () => {
    const all = [
      card("1", { tags: [T1], members: ["m1"], album: AL1 }),
      card("2", { tags: [T1], members: ["m2"], album: AL1 }),
      card("3", { tags: [T2], members: ["m1"] }),
    ];
    const byMember = filterByMember(all, "m1");
    const chips = buildTagChips(all, byMember, tags);
    expect(chips.map((c) => [c.id, c.have])).toEqual([[T2, 1], [T1, 1]]);
    const none = buildTagChips(all, byMember.filter((c) => !c.album_id), tags);
    expect(none.find((c) => c.id === T1)).toMatchObject({ have: 0, dimmed: true });
  });

  it("порожні стани: без карток / без тегів / порожній каталог тегів", () => {
    expect(buildTagChips([], [], tags)).toEqual([]);
    expect(buildTagChips([card("1")], [card("1")], tags)).toEqual([]);
    expect(buildTagChips([card("1", { tags: [T1] })], [], [])).toEqual([]);
  });

  it("тег є в all, але countCards порожній -> чип dimmed з have 0", () => {
    expect(buildTagChips([card("1", { tags: [T1] })], [], tags)).toEqual([
      { id: T1, name: "Концерт", have: 0, dimmed: true },
    ]);
  });

  it("однакові назви: стабільне сортування за id; регістр/апостроф не ламають", () => {
    const t = [
      { id: T2, name: "Same", is_system: false },
      { id: T1, name: "Same", is_system: false },
    ];
    const all = [card("1", { tags: [T1, T2] })];
    expect(buildTagChips(all, all, t).map((c) => c.id)).toEqual([T1, T2]);
  });
});

describe("лічильники правого списку з урахуванням тегів", () => {
  it("альбоми з усіх карток, числа — з відфільтрованих за учасницею й тегами", () => {
    const all = [
      card("1", { tags: [T1], album: AL1 }),
      card("2", { tags: [T2], album: AL1 }),
      card("3", { tags: [T1], album: AL2, status: "shipping" }),
      card("4", { tags: [T2] }),
    ];
    const m = new Map([meta(AL1, 2024), meta(AL2, 2023)]);
    const panel = buildAlbumPanel(all, filterByTags(all, [T1]), m);
    expect(panel.map((p) => [p.key, p.have, p.shipping, p.dimmed])).toEqual([
      ["none", 0, 0, true],
      [AL1, 1, 0, false],
      [AL2, 0, 1, false],
    ]);
  });
  it("теги без збігів -> усі пункти dimmed, але присутні", () => {
    const all = [card("1", { tags: [T1], album: AL1 }), card("2")];
    const panel = buildAlbumPanel(all, filterByTags(all, [T3]), new Map([meta(AL1, 2024)]));
    expect(panel.map((p) => p.dimmed)).toEqual([true, true]);
  });
});

describe("«Інше» першим", () => {
  it("альбоми без року/дати: «Інше» все одно перше", () => {
    const all = [card("1", { album: AL1 }), card("2", { album: AL2 }), card("3")];
    const m = new Map([meta(AL1, null), meta(AL2, null)]);
    expect(buildAlbumSections(all, m)[0].key).toBe("none");
    expect(buildAlbumPanel(all, all, m)[0].key).toBe("none");
  });
  it("лише «Інше» (без альбомів у каталозі) — одна секція", () => {
    const all = [card("1"), card("2")];
    expect(buildAlbumSections(all, new Map()).map((s) => s.key)).toEqual(["none"]);
    expect(buildAlbumPanel(all, all, new Map()).map((s) => s.key)).toEqual(["none"]);
  });
  it("соло: учасниця ігнорується, теги лишаються", () => {
    const known = {
      memberIds: new Set(["m1"]), albumIds: new Set<string>(), tagIds: new Set([T1]), hasNoAlbum: true, isSolo: true,
    };
    expect(sanitizeGroupPageParams({ memberId: "m1", albumId: "none", tagIds: [T1, T2] }, known)).toEqual({
      memberId: null, albumId: "none", tagIds: [T1],
    });
  });
  it("порожні стани: немає карток", () => {
    expect(buildAlbumSections([], new Map([meta(AL1, 2024)]))).toEqual([]);
    expect(buildAlbumPanel([], [], new Map([meta(AL1, 2024)]))).toEqual([]);
  });
  it("NO_ALBUM_LABEL", () => expect(NO_ALBUM_LABEL).toBe("Інше"));
});

describe("parseGroupPageParams: tag санітизація", () => {
  it("великі літери -> нижній регістр, дублікати (з різним регістром) зливаються", () => {
    expect(parseGroupPageParams({ tag: [T1.toUpperCase(), T1, T2] }).tagIds).toEqual([T1, T2]);
  });
  it("undefined/порожній масив/не-рядок -> []", () => {
    expect(parseGroupPageParams({ tag: undefined }).tagIds).toEqual([]);
    expect(parseGroupPageParams({ tag: [] }).tagIds).toEqual([]);
    expect(parseGroupPageParams({ tag: "   " }).tagIds).toEqual([]);
  });
  it("лише валідні серед сміття зберігаються у порядку появи", () => {
    expect(parseGroupPageParams({ tag: ["x", T2, "'; drop table", T1, uid(1).slice(1)] }).tagIds).toEqual([T2, T1]);
  });
  it("понад ліміт: рівно MAX_TAG_FILTERS", () => {
    const ids = Array.from({ length: MAX_TAG_FILTERS + 5 }, (_, i) => uid(300 + i));
    expect(parseGroupPageParams({ tag: ids }).tagIds).toEqual(ids.slice(0, MAX_TAG_FILTERS));
  });
  it("дублікати не з'їдають ліміт", () => {
    const ids = Array.from({ length: MAX_TAG_FILTERS }, (_, i) => uid(400 + i));
    expect(parseGroupPageParams({ tag: [ids[0], ids[0], ...ids] }).tagIds).toEqual(ids);
  });
  it("прототипні ключі не просочуються", () => {
    expect(parseGroupPageParams(Object.create({ tag: T1 })).tagIds).toEqual([]);
  });
  it("sanitize: усі невідомі теги відкидаються; порядок збережено", () => {
    const known = {
      memberIds: new Set<string>(), albumIds: new Set<string>(), tagIds: new Set([T1, T3]), hasNoAlbum: false, isSolo: false,
    };
    expect(sanitizeGroupPageParams({ memberId: null, albumId: null, tagIds: [T3, T2, T1] }, known).tagIds).toEqual([T3, T1]);
  });
  it("toggleTag понад ліміт: новий тег не додається, зняття працює", () => {
    const ids = Array.from({ length: MAX_TAG_FILTERS }, (_, i) => uid(500 + i));
    expect(toggleTag(ids, uid(499))).toEqual(ids);
    expect(toggleTag(ids, ids[0])).toHaveLength(MAX_TAG_FILTERS - 1);
    const href = groupHref("/groups", "g", { tagIds: toggleTag(ids, uid(499)) });
    const raw = new URL(href, "http://x").searchParams.getAll("tag");
    expect(parseGroupPageParams({ tag: raw }).tagIds).toEqual(ids);
  });
});

describe("groupHref / collectionGroupHref зберігають теги", () => {
  it("порядок member, album, tag; теги відсортовані й повторюються", () => {
    const href = groupHref("/groups", "g1", { memberId: "m", albumId: "none", tagIds: [T2, T1] });
    expect(href).toBe(`/groups/g1?member=m&album=none&tag=${T1}&tag=${T2}`);
  });
  it("тільки теги; порожній масив не дає ?; не мутує вхід", () => {
    const src = [T2, T1];
    expect(groupHref("/u/x/groups", "g", { tagIds: src })).toBe(`/u/x/groups/g?tag=${T1}&tag=${T2}`);
    expect(src).toEqual([T2, T1]);
    expect(groupHref("/groups", "g", { tagIds: [] })).toBe("/groups/g");
  });
  it("round-trip: groupHref -> parseGroupPageParams", () => {
    const href = groupHref("/groups", "g", { memberId: uid(1), albumId: AL1, tagIds: [T2, T1] });
    const sp = new URL(href, "http://x").searchParams;
    const parsed = parseGroupPageParams({ member: sp.get("member")!, album: sp.get("album")!, tag: sp.getAll("tag") });
    expect(parsed).toEqual({ memberId: uid(1), albumId: AL1, tagIds: [T1, T2] });
  });
  it("collectionGroupHref переносить теги й відкидає альбом, коли його не передано", () => {
    const href = collectionGroupHref("/cards", "g", { memberId: null, albumId: null, tagIds: [T1, T2] });
    const sp = new URL(href, "http://x").searchParams;
    expect(sp.getAll("tag").sort()).toEqual([T1, T2]);
    expect(sp.get("group")).toBe("g");
    expect(sp.has("album")).toBe(false);
  });
  it("collectionGroupHref без tagIds не додає tag", () => {
    expect(new URL(collectionGroupHref("/cards", "g"), "http://x").searchParams.has("tag")).toBe(false);
  });
});
