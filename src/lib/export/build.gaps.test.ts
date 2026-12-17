import { describe, expect, it } from "vitest";
import { buildExport } from "./build";
import type { ExportRaw, RawCard, RawProfile, RawTemplate } from "./types";

const B = "https://proj.supabase.co";
const OPTS = { supabaseUrl: B, exportedAt: new Date("2026-12-17T10:00:00Z"), exportedBy: "oleh" };
const U1 = "11111111-1111-4111-8111-111111111111";
const U2 = "22222222-2222-4222-8222-222222222222";
const U3 = "33333333-3333-4333-8333-333333333333";
const G1 = "aaaaaaa1-0000-4000-8000-000000000001";
const M1 = "bbbbbbb1-0000-4000-8000-000000000001";
const M2 = "bbbbbbb2-0000-4000-8000-000000000002";
const A1 = "ccccccc1-0000-4000-8000-000000000001";
const T1 = "ddddddd1-0000-4000-8000-000000000001";
const TS = "2026-12-01T00:00:00Z";
const cid = (n: number) => `${String(n).padStart(8, "0")}-0000-4000-8000-000000000000`;

const profile = (id: string, username: string, extra: Partial<RawProfile> = {}): RawProfile => ({
  id, username, display_name: username, avatar_url: null, favorite_member_id: null, favorite_album_id: null, ...extra,
});
const card = (n: number, over: Partial<RawCard> = {}): RawCard => ({
  id: cid(n), owner_id: U1, group_id: G1, member_id: null, album_id: null, caption: `c${n}`,
  image_path: `${U1}/${cid(n)}.webp`, created_at: `2026-12-01T10:${String(n % 60).padStart(2, "0")}:00Z`, updated_at: TS, ...over,
});
const tpl = (over: Partial<RawTemplate>): RawTemplate => ({
  id: "fffffff1-0000-4000-8000-000000000001", title: "T", description: null, created_by: U1, created_at: TS, updated_at: TS, kind: "manual",
  rule_group_id: null, rule_member_ids: [], rule_album_ids: [], rule_album_none: false, rule_exclude_album_ids: [],
  rule_exclude_album_none: false, rule_tag_ids: [], rule_exclude_tag_ids: [], ...over,
});
const raw = (over: Partial<ExportRaw> = {}): ExportRaw => ({
  profiles: [profile(U1, "oleh"), profile(U2, "bohdan")],
  groups: [{ id: G1, name: "ITZY", kind: "group", photo_path: null, created_by: U1, created_at: TS }],
  members: [
    { id: M1, group_id: G1, name: "Yeji", photo_path: null, created_by: U1, created_at: TS },
    { id: M2, group_id: G1, name: "Yuna", photo_path: null, created_by: U1, created_at: TS },
  ],
  albums: [{ id: A1, group_id: G1, title: "Cheshire", year: 2022, release_date: "2022-11-30", cover_path: null, cover_color: null, created_by: U1, created_at: TS }],
  tags: [{ id: T1, name: "POB", is_system: true, created_by: null, created_at: TS }],
  cards: [], cardTags: [], cardMembers: [], collectionItems: [], templates: [], templateSections: [], templateCards: [], templateSaves: [],
  ...over,
});
const parse = (r: ReturnType<typeof buildExport>, f: string) => JSON.parse(r.files[f]!);

describe("buildExport: приватність (прогалини)", () => {
  it("жодного '@' у data/*.json, CSV і README, навіть коли поля профілю містять email-подібні дані, а avatar_url — Google", () => {
    const r = buildExport(
      raw({
        profiles: [
          // username/display_name без '@' (так у БД), але зловмисні «зайві» поля в сирому рядку не мають просочитись
          { ...profile(U1, "oleh", { avatar_url: "https://lh3.googleusercontent.com/a/ACg8oc?sz=96" }), email: "oleh@gmail.com", raw_user_meta_data: { email: "a@b.c" } } as unknown as RawProfile,
          profile(U2, "bohdan"),
        ],
        cards: [card(1)],
        collectionItems: [{ user_id: U1, card_id: cid(1), status: "have", quantity: 1, note: null, added_at: TS, featured_at: null }],
      }),
      OPTS,
    );
    for (const f of ["data/profiles.json", "data/catalog.json", "data/collections.json", "data/templates.json", "csv/cards.csv", "csv/collection-oleh.csv", "README.txt"]) {
      expect(r.files[f], f).toBeDefined();
      expect(r.files[f], f).not.toContain("@");
    }
    expect(r.files["data/profiles.json"]).not.toMatch(/email|googleusercontent|avatar_url/i);
    expect(JSON.stringify(r.manifest)).not.toContain("@");
  });

  it("профіль має рівно allowlist-ключі", () => {
    const r = buildExport(raw(), OPTS);
    for (const p of parse(r, "data/profiles.json")) {
      expect(Object.keys(p).sort()).toEqual(["avatar", "displayName", "favoriteAlbumId", "favoriteMemberId", "id", "username"]);
    }
  });

  it("Google/чужий/кривий avatar_url → avatar null і немає завдання на фото", () => {
    for (const url of [
      "https://lh3.googleusercontent.com/a/x",
      "https://evil.example/storage/v1/object/public/avatars/u/1.webp",
      "not a url", "", null,
      `${B}/storage/v1/object/public/cards/${U1}/1.webp`, // інший bucket
    ]) {
      const r = buildExport(raw({ profiles: [profile(U1, "oleh", { avatar_url: url })] }), OPTS);
      expect(parse(r, "data/profiles.json")[0].avatar, String(url)).toBeNull();
      expect(r.photos.filter((p) => p.path.startsWith("photos/avatars/")), String(url)).toHaveLength(0);
    }
  });

  it("власний avatar зі Storage → завдання на фото з правильним URL, навіть якщо supabaseUrl із '/' в кінці", () => {
    const avatar = `${B}/storage/v1/object/public/avatars/${U1}/1700.webp`;
    const r = buildExport(raw({ profiles: [profile(U1, "oleh", { avatar_url: avatar })] }), { ...OPTS, supabaseUrl: `${B}/` });
    expect(r.photos).toEqual([{ url: avatar, path: "photos/avatars/oleh.webp" }]);
  });

  it("експорт для користувача з exportedBy=null не падає й README пише «невідомо»", () => {
    const r = buildExport(raw(), { ...OPTS, exportedBy: null });
    expect(r.files["README.txt"]).toContain("невідомо");
  });
});

describe("buildExport: дані (прогалини)", () => {
  it("картка без фото-файлу в Storage все одно в JSON; фото-завдання є для кожної картки, URL у bucket cards", () => {
    const r = buildExport(raw({ cards: [card(1), card(2)] }), OPTS);
    const cardJobs = r.photos.filter((p) => p.path.startsWith("photos/cards/"));
    expect(cardJobs).toHaveLength(2);
    for (const j of cardJobs) expect(j.url).toMatch(new RegExp(`^${B}/storage/v1/object/public/cards/`));
  });

  it("група/учасниця/альбом без фото → photo: null і без завдань", () => {
    const r = buildExport(raw(), OPTS);
    const c = parse(r, "data/catalog.json");
    expect(c.groups[0].photo).toBeNull();
    expect(c.members.every((m: { photo: unknown }) => m.photo === null)).toBe(true);
    expect(c.albums[0].photo).toBeNull();
    expect(r.photos).toHaveLength(0);
  });

  it("«Інше»: картка без альбому → CSV «Інше», JSON album null, папка «Інше»", () => {
    const r = buildExport(raw({ cards: [card(1)] }), OPTS);
    expect(parse(r, "data/catalog.json").cards[0].album).toBeNull();
    expect(r.files["csv/cards.csv"]).toContain(",Інше,");
    expect(r.photos[0]!.path).toContain("/Інше/");
  });

  it("юніти: підпис «Yeji, Yuna» незалежно від порядку в card_members, memberLabel «Уся група» без учасниць", () => {
    const r = buildExport(
      raw({
        cards: [card(1), card(2)],
        cardMembers: [{ card_id: cid(1), member_id: M2 }, { card_id: cid(1), member_id: M1 }],
      }),
      OPTS,
    );
    const cs = parse(r, "data/catalog.json").cards;
    expect(cs[0].memberLabel).toBe("Yeji, Yuna");
    expect(cs[0].members.map((m: { name: string }) => m.name)).toEqual(["Yeji", "Yuna"]);
    expect(cs[1].memberLabel).toBe("Уся група");
    expect(cs[1].members).toEqual([]);
  });

  it("member_id має пріоритет над card_members (одиночна картка)", () => {
    const r = buildExport(raw({ cards: [card(1, { member_id: M1 })], cardMembers: [{ card_id: cid(1), member_id: M2 }] }), OPTS);
    expect(parse(r, "data/catalog.json").cards[0].memberLabel).toBe("Yeji");
  });

  it("колекції ВСІХ користувачів: окремий CSV на кожного (навіть порожня колекція), статуси, featured, кількість", () => {
    const r = buildExport(
      raw({
        profiles: [profile(U1, "oleh"), profile(U2, "bohdan"), profile(U3, "empty")],
        cards: [card(1), card(2, { owner_id: U2 })],
        collectionItems: [
          { user_id: U1, card_id: cid(1), status: "have", quantity: 3, note: "нотатка, з комою", added_at: TS, featured_at: TS },
          { user_id: U1, card_id: cid(2), status: "wishlist", quantity: 1, note: null, added_at: TS, featured_at: null },
          { user_id: U2, card_id: cid(1), status: "shipping", quantity: 2, note: null, added_at: TS, featured_at: null },
        ],
      }),
      OPTS,
    );
    const cols = parse(r, "data/collections.json");
    expect(cols.map((c: { user: { username: string } }) => c.user.username)).toEqual(["bohdan", "empty", "oleh"]);
    const by = Object.fromEntries(cols.map((c: { user: { username: string }; items: unknown[] }) => [c.user.username, c.items]));
    expect(by.oleh).toHaveLength(2);
    expect(by.bohdan).toHaveLength(1);
    expect(by.empty).toHaveLength(0);
    expect(by.oleh.map((i: { status: string }) => i.status).sort()).toEqual(["have", "wishlist"]);
    expect(by.oleh.find((i: { cardId: string }) => i.cardId === cid(1)).featured).toBe(true);
    expect(r.files["csv/collection-oleh.csv"]).toContain("В наявності,3,\"нотатка, з комою\"");
    expect(r.files["csv/collection-bohdan.csv"]).toContain("В дорозі,2,");
    expect(r.files["csv/collection-empty.csv"]!.trim().split("\r\n")).toHaveLength(1);
  });

  it("запис колекції на картку, якої немає → рядок лишається, попередження, без винятку", () => {
    const r = buildExport(raw({ collectionItems: [{ user_id: U1, card_id: cid(9), status: "have", quantity: 1, note: null, added_at: TS, featured_at: null }] }), OPTS);
    expect(r.warnings.some((w) => w.includes(cid(9)))).toBe(true);
    expect(parse(r, "data/collections.json").find((c: { user: { username: string } }) => c.user.username === "oleh").items).toHaveLength(1);
  });

  it("два користувачі з однаковим username → CSV колекцій не перезаписують один одного", () => {
    const r = buildExport(
      raw({
        profiles: [profile(U1, "same"), profile(U2, "same")],
        cards: [card(1)],
        collectionItems: [
          { user_id: U1, card_id: cid(1), status: "have", quantity: 1, note: "A", added_at: TS, featured_at: null },
          { user_id: U2, card_id: cid(1), status: "have", quantity: 7, note: "B", added_at: TS, featured_at: null },
        ],
      }),
      OPTS,
    );
    const csvs = Object.keys(r.files).filter((f) => f.startsWith("csv/collection-"));
    expect(csvs).toHaveLength(2);
  });

  it("два профілі з однаковим username → аватари не перезаписують один одного", () => {
    const av = (u: string) => `${B}/storage/v1/object/public/avatars/${u}/1.webp`;
    const r = buildExport(raw({ profiles: [profile(U1, "same", { avatar_url: av(U1) }), profile(U2, "same", { avatar_url: av(U2) })] }), OPTS);
    const paths = r.photos.map((p) => p.path.toLowerCase());
    expect(new Set(paths).size).toBe(2);
  });

  it("username, що відрізняються лише регістром, не збігаються в шляхах (Windows)", () => {
    const av = (u: string) => `${B}/storage/v1/object/public/avatars/${u}/1.webp`;
    const r = buildExport(raw({ profiles: [profile(U1, "Oleh", { avatar_url: av(U1) }), profile(U2, "oleh", { avatar_url: av(U2) })] }), OPTS);
    expect(new Set(r.photos.map((p) => p.path.toLowerCase())).size).toBe(2);
  });

  it("усі шляхи фото унікальні без урахування регістру при 200 однойменних картках", () => {
    const cards = Array.from({ length: 200 }, (_, i) => card(i + 1, { caption: "Same Title" }));
    const r = buildExport(raw({ cards }), OPTS);
    expect(new Set(r.photos.map((p) => p.path.toLowerCase())).size).toBe(200);
  });

  it("картки з однаковою назвою і однаковим id8 (колізія префікса) → усе одно унікальні", () => {
    const mk = (suffix: string) => card(1, { id: `00000001-0000-4000-8000-${suffix}`, caption: "x" });
    const r = buildExport(raw({ cards: [mk("000000000001"), mk("000000000002"), mk("000000000003")] }), OPTS);
    expect(new Set(r.photos.map((p) => p.path.toLowerCase())).size).toBe(3);
  });

  it("небезпечні назви (CON, '..', довгі, емодзі) у гурті/альбомі/учасниці не ламають шляхи", () => {
    const r = buildExport(
      raw({
        groups: [{ id: G1, name: "CON", kind: "group", photo_path: `${U1}/g.webp`, created_by: U1, created_at: TS }],
        albums: [{ id: A1, group_id: G1, title: "../../" + "я".repeat(300) + "💜", year: null, release_date: null, cover_path: `${U1}/c.jpg`, cover_color: null, created_by: U1, created_at: TS }],
        cards: [card(1, { album_id: A1, caption: "NUL" })],
      }),
      OPTS,
    );
    for (const p of r.photos) {
      expect(p.path).not.toMatch(/(^|\/)\.\.(\/|$)/);
      expect(p.path.split("/").every((s) => s.length > 0 && !/^(con|nul|prn|aux)(\..*)?$/i.test(s))).toBe(true);
    }
  });
});

describe("buildExport: темплейти (прогалини)", () => {
  const MT = "fffffff1-0000-4000-8000-000000000001";
  const DT = "fffffff2-0000-4000-8000-000000000002";

  it("manual: порожній темплейт без розділів, розділ без карток, порядок за position, savedBy відсортований", () => {
    const r = buildExport(
      raw({
        cards: [card(1), card(2)],
        templates: [tpl({ id: MT, title: "M" })],
        templateSections: [
          { id: "s2", template_id: MT, title: "B", position: 2, album_id: null },
          { id: "s1", template_id: MT, title: "A", position: 1, album_id: A1 },
          { id: "s3", template_id: MT, title: "Порожній", position: 3, album_id: null },
        ],
        templateCards: [
          { template_id: MT, section_id: "s1", card_id: cid(2), position: 2 },
          { template_id: MT, section_id: "s1", card_id: cid(1), position: 1 },
        ],
        templateSaves: [{ user_id: U2, template_id: MT }, { user_id: U1, template_id: MT }],
      }),
      OPTS,
    );
    const [t] = parse(r, "data/templates.json");
    expect(t.kind).toBe("manual");
    expect(t.rule).toBeUndefined();
    expect(t.sections.map((s: { title: string }) => s.title)).toEqual(["A", "B", "Порожній"]);
    expect(t.sections[0].albumTitle).toBe("Cheshire");
    expect(t.sections[0].cards.map((c: { cardId: string }) => c.cardId)).toEqual([cid(1), cid(2)]);
    expect(t.sections[2].cards).toEqual([]);
    expect(t.savedBy).toEqual(["bohdan", "oleh"]);
  });

  it("dynamic: правило містить назви, album_none/exclude, і НЕ містить розділів/карток", () => {
    const r = buildExport(
      raw({
        templates: [
          tpl({
            id: DT, kind: "dynamic", rule_group_id: G1, rule_member_ids: [M1, M2], rule_album_ids: [A1], rule_album_none: true,
            rule_exclude_album_ids: [A1], rule_exclude_album_none: true, rule_tag_ids: [T1], rule_exclude_tag_ids: [T1],
          }),
        ],
      }),
      OPTS,
    );
    const [t] = parse(r, "data/templates.json");
    expect(t.sections).toBeUndefined();
    expect(t.rule).toEqual({
      groupId: G1, groupName: "ITZY",
      members: [{ id: M1, name: "Yeji" }, { id: M2, name: "Yuna" }],
      albums: [{ id: A1, title: "Cheshire" }], albumNone: true,
      excludeAlbums: [{ id: A1, title: "Cheshire" }], excludeAlbumNone: true,
      tags: [{ id: T1, name: "POB" }], excludeTags: [{ id: T1, name: "POB" }],
    });
  });

  it("dynamic із порожнім правилом (усе) і rule_group_id null", () => {
    const r = buildExport(raw({ templates: [tpl({ id: DT, kind: "dynamic" })] }), OPTS);
    const [t] = parse(r, "data/templates.json");
    expect(t.rule.groupId).toBeNull();
    expect(t.rule.groupName).toBeNull();
    expect(t.rule.members).toEqual([]);
    expect(r.warnings).toEqual([]);
  });

  it("dynamic: посилання на видалену учасницю/тег → name null + попередження, експорт не падає", () => {
    const r = buildExport(raw({ templates: [tpl({ id: DT, kind: "dynamic", rule_member_ids: ["gone"], rule_tag_ids: ["gone2"] })] }), OPTS);
    const [t] = parse(r, "data/templates.json");
    expect(t.rule.members).toEqual([{ id: "gone", name: null }]);
    expect(r.warnings.length).toBeGreaterThanOrEqual(2);
  });

  it("mixed: manual і dynamic разом, кількість у manifest", () => {
    const r = buildExport(raw({ templates: [tpl({ id: MT }), tpl({ id: DT, kind: "dynamic", created_at: "2026-12-02T00:00:00Z" })] }), OPTS);
    expect(parse(r, "data/templates.json").map((t: { kind: string }) => t.kind)).toEqual(["manual", "dynamic"]);
    expect(r.manifest.counts.templates).toBe(2);
  });
});

describe("buildExport: загальне (прогалини)", () => {
  it("детермінізм: той самий вхід (у іншому порядку) → ті самі файли", () => {
    const base = raw({ cards: [card(1), card(2), card(3)], cardTags: [{ card_id: cid(1), tag_id: T1 }] });
    const shuffled: ExportRaw = { ...base, cards: [...base.cards].reverse(), profiles: [...base.profiles].reverse(), members: [...base.members].reverse() };
    const a = buildExport(base, OPTS);
    const b = buildExport(shuffled, OPTS);
    for (const f of Object.keys(a.files)) expect(b.files[f], f).toBe(a.files[f]);
    expect(b.photos.map((p) => p.path).sort()).toEqual(a.photos.map((p) => p.path).sort());
  });

  it("вхідні масиви не мутуються", () => {
    const r0 = raw({ cards: [card(2), card(1)], cardTags: [{ card_id: cid(1), tag_id: T1 }] });
    const snap = JSON.stringify(r0);
    buildExport(r0, OPTS);
    expect(JSON.stringify(r0)).toBe(snap);
  });

  it("порожня БД (жодного рядка) → валідні JSON, CSV лише з заголовком", () => {
    const empty: ExportRaw = { profiles: [], groups: [], members: [], albums: [], tags: [], cards: [], cardTags: [], cardMembers: [], collectionItems: [], templates: [], templateSections: [], templateCards: [], templateSaves: [] };
    const r = buildExport(empty, OPTS);
    for (const f of Object.keys(r.files).filter((x) => x.endsWith(".json"))) expect(() => JSON.parse(r.files[f]!)).not.toThrow();
    expect(r.photos).toEqual([]);
    expect(r.files["csv/cards.csv"]!.trim().split("\r\n")).toHaveLength(1);
  });

  it("ZIP-шляхи тексту не містять небезпечних сегментів, навіть коли username небезпечний", () => {
    const r = buildExport(raw({ profiles: [profile(U1, "../../x"), profile(U2, "a\\b")] }), OPTS);
    for (const p of Object.keys(r.files)) expect(p).not.toMatch(/(^|\/)\.\.(\/|$)|\\|^\//);
  });

  it("формули в підписах/нотатках/назвах захищені у CSV колекції й карток", () => {
    const r = buildExport(
      raw({
        cards: [card(1, { caption: "=1+1" })],
        collectionItems: [{ user_id: U1, card_id: cid(1), status: "have", quantity: 1, note: "@evil", added_at: TS, featured_at: null }],
      }),
      OPTS,
    );
    expect(r.files["csv/cards.csv"]).toContain(",'=1+1,");
    expect(r.files["csv/collection-oleh.csv"]).toContain("'@evil");
    expect(r.files["csv/collection-oleh.csv"]).toContain("'=1+1");
  });

  it("JSON зберігає caption дослівно (захист формул лише в CSV)", () => {
    const r = buildExport(raw({ cards: [card(1, { caption: "=1+1" })] }), OPTS);
    expect(parse(r, "data/catalog.json").cards[0].caption).toBe("=1+1");
  });
});
