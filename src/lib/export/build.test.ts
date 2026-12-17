import { describe, expect, it } from "vitest";
import { buildExport, manifestFile } from "./build";
import type { ExportRaw, RawTemplate } from "./types";

const URL_BASE = "https://proj.supabase.co";
const U1 = "11111111-1111-4111-8111-111111111111";
const U2 = "22222222-2222-4222-8222-222222222222";
const G1 = "aaaaaaa1-0000-4000-8000-000000000001";
const G2 = "aaaaaaa2-0000-4000-8000-000000000002";
const M1 = "bbbbbbb1-0000-4000-8000-000000000001";
const M2 = "bbbbbbb2-0000-4000-8000-000000000002";
const M3 = "bbbbbbb3-0000-4000-8000-000000000003";
const A1 = "ccccccc1-0000-4000-8000-000000000001";
const A2 = "ccccccc2-0000-4000-8000-000000000002";
const T1 = "ddddddd1-0000-4000-8000-000000000001";
const T2 = "ddddddd2-0000-4000-8000-000000000002";
const C = (n: number) => `eeeeeee${n}-0000-4000-8000-00000000000${n}`;
const TPL_M = "fffffff1-0000-4000-8000-000000000001";
const TPL_D = "fffffff2-0000-4000-8000-000000000002";
const S1 = "99999991-0000-4000-8000-000000000001";
const S2 = "99999992-0000-4000-8000-000000000002";
const FILE = (n: number) => `${U1}/0000000${n}-0000-4000-8000-000000000000.webp`;

const emptyTemplate = {
  description: null,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-02T00:00:00Z",
  rule_group_id: null,
  rule_member_ids: [],
  rule_album_ids: [],
  rule_album_none: false,
  rule_exclude_album_ids: [],
  rule_exclude_album_none: false,
  rule_tag_ids: [],
  rule_exclude_tag_ids: [],
};

function fixture(): ExportRaw {
  const manual: RawTemplate = { ...emptyTemplate, id: TPL_M, title: "Мій темплейт", created_by: U1, kind: "manual" };
  const dynamic: RawTemplate = {
    ...emptyTemplate,
    id: TPL_D,
    title: "Правило",
    created_by: U2,
    kind: "dynamic",
    rule_group_id: G1,
    rule_member_ids: [M1],
    rule_album_ids: [A1],
    rule_album_none: true,
    rule_exclude_album_ids: [A2],
    rule_exclude_album_none: false,
    rule_tag_ids: [T1],
    rule_exclude_tag_ids: [T2],
  };
  return {
    profiles: [
      { id: U1, username: "oleh", display_name: "Олег", avatar_url: `${URL_BASE}/storage/v1/object/public/avatars/${U1}/1.webp`, favorite_member_id: M1, favorite_album_id: A1 },
      { id: U2, username: "bohdan", display_name: "Богдан", avatar_url: "https://lh3.googleusercontent.com/a/xyz", favorite_member_id: null, favorite_album_id: null },
    ],
    groups: [
      { id: G1, name: "ITZY", kind: "group", photo_path: `${U1}/0000000a-0000-4000-8000-000000000000.webp`, created_by: U1, created_at: "2026-12-01T00:00:00Z" },
      { id: G2, name: "Solo: Artist?", kind: "solo", photo_path: null, created_by: U2, created_at: "2026-12-01T00:00:00Z" },
    ],
    members: [
      { id: M1, group_id: G1, name: "Yeji", photo_path: null, created_by: U1, created_at: "2026-12-01T00:00:00Z" },
      { id: M2, group_id: G1, name: "Yuna", photo_path: `${U1}/0000000b-0000-4000-8000-000000000000.webp`, created_by: U1, created_at: "2026-12-01T00:00:00Z" },
      { id: M3, group_id: G2, name: "Solo: Artist?", photo_path: null, created_by: U2, created_at: "2026-12-01T00:00:00Z" },
    ],
    albums: [
      { id: A1, group_id: G1, title: "Cheshire", year: 2022, release_date: "2022-11-30", cover_path: `${U1}/0000000c-0000-4000-8000-000000000000.jpg`, cover_color: "#aabbcc", created_by: U1, created_at: "2026-12-01T00:00:00Z" },
      { id: A2, group_id: G1, title: "Kill My Doubt", year: null, release_date: null, cover_path: null, cover_color: null, created_by: U1, created_at: "2026-12-01T00:00:00Z" },
    ],
    tags: [
      { id: T1, name: "POB", is_system: true, created_by: null, created_at: "2026-12-01T00:00:00Z" },
      { id: T2, name: "Фансайн", is_system: false, created_by: U1, created_at: "2026-12-01T00:00:00Z" },
    ],
    cards: [
      // одиночна з альбомом
      { id: C(1), owner_id: U1, group_id: G1, member_id: M1, album_id: A1, caption: "=HYPERLINK(\"x\")", image_path: FILE(1), created_at: "2026-12-01T10:00:00Z", updated_at: "2026-12-01T10:00:00Z" },
      // юніт без альбому («Інше»)
      { id: C(2), owner_id: U1, group_id: G1, member_id: null, album_id: null, caption: "Unit, \"special\"", image_path: FILE(2), created_at: "2026-12-01T11:00:00Z", updated_at: "2026-12-01T11:00:00Z" },
      // уся група
      { id: C(3), owner_id: U2, group_id: G1, member_id: null, album_id: A2, caption: "Group", image_path: FILE(3), created_at: "2026-12-01T12:00:00Z", updated_at: "2026-12-01T12:00:00Z" },
      // соло
      { id: C(4), owner_id: U2, group_id: G2, member_id: M3, album_id: null, caption: "Solo", image_path: FILE(4), created_at: "2026-12-01T13:00:00Z", updated_at: "2026-12-01T13:00:00Z" },
    ],
    cardTags: [
      { card_id: C(1), tag_id: T1 },
      { card_id: C(1), tag_id: T2 },
    ],
    cardMembers: [
      { card_id: C(2), member_id: M2 },
      { card_id: C(2), member_id: M1 },
    ],
    collectionItems: [
      { user_id: U1, card_id: C(1), status: "have", quantity: 2, note: "рядок1\nрядок2", added_at: "2026-12-03T00:00:00Z", featured_at: "2026-12-04T00:00:00Z" },
      { user_id: U1, card_id: C(2), status: "shipping", quantity: 1, note: null, added_at: "2026-12-03T01:00:00Z", featured_at: null },
      { user_id: U2, card_id: C(3), status: "wishlist", quantity: 1, note: null, added_at: "2026-12-03T02:00:00Z", featured_at: null },
    ],
    templates: [manual, dynamic],
    templateSections: [
      { id: S2, template_id: TPL_M, title: "Інше", position: 2, album_id: null },
      { id: S1, template_id: TPL_M, title: "Cheshire", position: 1, album_id: A1 },
    ],
    templateCards: [
      { template_id: TPL_M, section_id: S1, card_id: C(1), position: 1 },
      { template_id: TPL_M, section_id: S2, card_id: C(2), position: 1 },
    ],
    templateSaves: [{ user_id: U2, template_id: TPL_M }],
  };
}

const opts = { supabaseUrl: URL_BASE, exportedAt: new Date("2026-12-17T10:00:00Z"), exportedBy: "oleh" };
const parse = (s: string) => JSON.parse(s);

describe("buildExport", () => {
  const raw = fixture();
  const out = buildExport(raw, opts);
  const catalog = parse(out.files["data/catalog.json"]!);

  it("генерує очікувані файли", () => {
    expect(Object.keys(out.files).sort()).toEqual([
      "README.txt",
      "csv/cards.csv",
      "csv/collection-bohdan.csv",
      "csv/collection-oleh.csv",
      "data/catalog.json",
      "data/collections.json",
      "data/profiles.json",
      "data/templates.json",
    ]);
  });

  it("кожне photo/avatar у JSON є серед шляхів фото й навпаки (унікальні)", () => {
    const paths = new Set(out.photos.map((p) => p.path));
    expect(paths.size).toBe(out.photos.length);
    const referenced: string[] = [
      ...catalog.cards.map((c: { photo: string }) => c.photo),
      ...catalog.groups.map((g: { photo: string | null }) => g.photo),
      ...catalog.members.map((m: { photo: string | null }) => m.photo),
      ...catalog.albums.map((a: { photo: string | null }) => a.photo),
      ...parse(out.files["data/profiles.json"]!).map((p: { avatar: string | null }) => p.avatar),
    ].filter(Boolean);
    expect(referenced.sort()).toEqual([...paths].sort());
    expect(out.photos.every((p) => p.url.startsWith(`${URL_BASE}/storage/v1/object/public/`))).toBe(true);
  });

  it("юніт: учасниці за алфавітом, підпис «Yeji, Yuna», альбом null → «Інше»", () => {
    const unit = catalog.cards.find((c: { id: string }) => c.id === C(2));
    expect(unit.members.map((m: { name: string }) => m.name)).toEqual(["Yeji", "Yuna"]);
    expect(unit.memberLabel).toBe("Yeji, Yuna");
    expect(unit.album).toBeNull();
    expect(unit.photo).toBe("photos/cards/ITZY/Інше/Yeji, Yuna - Unit, _special_ - eeeeeee2.webp");
  });

  it("«уся група» і соло", () => {
    const whole = catalog.cards.find((c: { id: string }) => c.id === C(3));
    expect(whole.members).toEqual([]);
    expect(whole.memberLabel).toBe("Уся група");
    const solo = catalog.cards.find((c: { id: string }) => c.id === C(4));
    expect(solo.group.name).toBe("Solo: Artist?");
    expect(solo.photo).toContain("photos/cards/Solo_ Artist_/Інше/");
  });

  it("теги картки", () => {
    const c1 = catalog.cards.find((c: { id: string }) => c.id === C(1));
    expect(c1.tags.map((t: { name: string }) => t.name)).toEqual(["Фансайн", "POB"]);
    expect(c1.createdBy).toBe("oleh");
  });

  it("колекції двох користувачів: статуси й featured", () => {
    const cols = parse(out.files["data/collections.json"]!);
    expect(cols.map((c: { user: { username: string } }) => c.user.username)).toEqual(["bohdan", "oleh"]);
    const oleh = cols.find((c: { user: { username: string } }) => c.user.username === "oleh");
    expect(oleh.items).toEqual([
      { cardId: C(1), status: "have", quantity: 2, note: "рядок1\nрядок2", addedAt: "2026-12-03T00:00:00Z", featured: true },
      { cardId: C(2), status: "shipping", quantity: 1, note: null, addedAt: "2026-12-03T01:00:00Z", featured: false },
    ]);
    expect(cols[0].items[0].status).toBe("wishlist");
  });

  it("manual-темплейт: розділи за позицією, картки, savedBy", () => {
    const tpls = parse(out.files["data/templates.json"]!);
    const manual = tpls.find((t: { id: string }) => t.id === TPL_M);
    expect(manual.kind).toBe("manual");
    expect(manual.savedBy).toEqual(["bohdan"]);
    expect(manual.sections.map((s: { title: string }) => s.title)).toEqual(["Cheshire", "Інше"]);
    expect(manual.sections[0]).toMatchObject({ albumId: A1, albumTitle: "Cheshire", cards: [{ cardId: C(1), position: 1 }] });
    expect(manual.sections[1].albumId).toBeNull();
    expect(manual.rule).toBeUndefined();
  });

  it("dynamic-темплейт: правило з назвами, включення/виключення, album_none", () => {
    const tpls = parse(out.files["data/templates.json"]!);
    const dyn = tpls.find((t: { id: string }) => t.id === TPL_D);
    expect(dyn.sections).toBeUndefined();
    expect(dyn.createdBy).toBe("bohdan");
    expect(dyn.rule).toEqual({
      groupId: G1,
      groupName: "ITZY",
      members: [{ id: M1, name: "Yeji" }],
      albums: [{ id: A1, title: "Cheshire" }],
      albumNone: true,
      excludeAlbums: [{ id: A2, title: "Kill My Doubt" }],
      excludeAlbumNone: false,
      tags: [{ id: T1, name: "POB" }],
      excludeTags: [{ id: T2, name: "Фансайн" }],
    });
  });

  it("профілі: лише allowlist полів; Google-аватар → null без завдання на фото", () => {
    const profiles = parse(out.files["data/profiles.json"]!);
    expect(Object.keys(profiles[0]).sort()).toEqual(
      ["avatar", "displayName", "favoriteAlbumId", "favoriteMemberId", "id", "username"],
    );
    const bohdan = profiles.find((p: { username: string }) => p.username === "bohdan");
    expect(bohdan.avatar).toBeNull();
    expect(out.photos.some((p) => p.url.includes("googleusercontent"))).toBe(false);
    const oleh = profiles.find((p: { username: string }) => p.username === "oleh");
    expect(oleh.avatar).toBe("photos/avatars/oleh.webp");
  });

  it("жодного email у результаті", () => {
    const all = Object.values(out.files).join("\n") + JSON.stringify(out.manifest);
    expect(all).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
    expect(all).not.toContain("googleusercontent");
    expect(all).not.toContain("allowed_emails");
  });

  it("counts у manifest = реальні довжини", () => {
    expect(out.manifest.counts).toEqual({
      profiles: 2,
      groups: 2,
      members: 3,
      albums: 2,
      tags: 2,
      cards: 4,
      collectionItems: 3,
      templates: 2,
      photos: out.photos.length,
    });
    expect(out.manifest.format).toBe("kyo-collector-export");
    expect(out.manifest.exportedBy).toBe("oleh");
    expect(out.warnings).toEqual([]);
  });

  it("manifestFile додає missingPhotos", () => {
    const m = parse(manifestFile(out.manifest, [{ path: "p", url: "u", reason: "HTTP 404" }]));
    expect(m.missingPhotos).toHaveLength(1);
    expect(m.counts.cards).toBe(4);
  });

  it("CSV: BOM, захист від формули, «Інше», підпис юніта", () => {
    const csv = out.files["csv/cards.csv"]!;
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain("Інше");
    expect(csv).toContain('"Yeji, Yuna"');
    const col = out.files["csv/collection-oleh.csv"]!;
    expect(col).toContain("В наявності");
    expect(col).toContain("В дорозі");
    expect(col).toContain('"рядок1\nрядок2"');
    expect(out.files["csv/collection-bohdan.csv"]).toContain("Wishlist");
  });

  it("README українською зі статусами", () => {
    expect(out.files["README.txt"]).toContain("«В наявності»");
    expect(out.files["README.txt"]).toContain("«Інше»");
  });

  it("невідомі посилання → попередження, а не виняток", () => {
    const bad = fixture();
    bad.cards[0]!.album_id = "00000000-0000-4000-8000-00000000dead";
    bad.cards[1]!.group_id = "00000000-0000-4000-8000-00000000beef";
    bad.collectionItems.push({ ...bad.collectionItems[0]!, card_id: "00000000-0000-4000-8000-000000000bad" });
    bad.cardTags.push({ card_id: C(1), tag_id: "00000000-0000-4000-8000-00000000fa11" });
    const res = buildExport(bad, opts);
    expect(res.warnings.length).toBeGreaterThanOrEqual(4);
    const c1 = parse(res.files["data/catalog.json"]!).cards.find((c: { id: string }) => c.id === C(1));
    expect(c1.album).toEqual({ id: "00000000-0000-4000-8000-00000000dead", title: null });
  });

  it("однакові назви карток → різні шляхи", () => {
    const dup = fixture();
    dup.cards.push({ ...dup.cards[0]!, id: "eeeeeee9-0000-4000-8000-000000000009", image_path: FILE(9) });
    const res = buildExport(dup, opts);
    const paths = res.photos.map((p) => p.path.toLowerCase());
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("порожні дані → валідні файли", () => {
    const empty: ExportRaw = {
      profiles: [], groups: [], members: [], albums: [], tags: [], cards: [], cardTags: [], cardMembers: [],
      collectionItems: [], templates: [], templateSections: [], templateCards: [], templateSaves: [],
    };
    const res = buildExport(empty, opts);
    expect(parse(res.files["data/catalog.json"]!).cards).toEqual([]);
    expect(res.photos).toEqual([]);
  });
});
