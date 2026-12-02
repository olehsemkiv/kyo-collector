import { describe, expect, it } from "vitest";
import {
  buildCollectionHref,
  filtersFromFormData,
  parseCollectionParams,
  sanitizeCollectionFilters,
  MAX_Q_LENGTH,
  type CollectionFilters,
  type RawSearchParams,
} from "./params";

const G = "11111111-1111-4111-8111-111111111111";
const G2 = "99999999-9999-4999-8999-999999999999";
const M = "22222222-2222-4222-8222-222222222222";
const M2 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const A = "33333333-3333-4333-8333-333333333333";
const A2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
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

function reparse(href: string): CollectionFilters {
  const sp = new URL(href, "http://x").searchParams;
  const raw: RawSearchParams = {};
  for (const k of new Set(sp.keys())) raw[k] = sp.getAll(k);
  return parseCollectionParams(raw);
}

describe("parseCollectionParams: uuid", () => {
  it("відкидає сміття, але не кидає винятків", () => {
    const garbage = [
      `${G}\n`,
      ` ${G}`,
      `${G} `,
      G.replace(/-/g, ""),
      G.slice(0, -1),
      `${G}0`,
      "gggggggg-gggg-gggg-gggg-gggggggggggg",
      "null",
      "undefined",
      "%00",
      "'; drop table cards;--",
      "1,2",
      "a".repeat(10000),
    ];
    for (const g of garbage) {
      expect(parseCollectionParams({ group: g }).groupId, JSON.stringify(g)).toBeNull();
    }
  });

  it("верхній регістр -> lowercase для group/member/album/tag", () => {
    const r = parseCollectionParams({
      group: G.toUpperCase(),
      member: M2.toUpperCase(),
      album: A2.toUpperCase(),
      tag: [T1.toUpperCase()],
    });
    expect(r).toMatchObject({ groupId: G, memberId: M2, albumId: A2, tagIds: [T1] });
  });

  it("member/album без валідного group відкидаються (group = сміття)", () => {
    const r = parseCollectionParams({ group: "abc", member: M, album: A });
    expect([r.groupId, r.memberId, r.albumId]).toEqual([null, null, null]);
  });

  it("невалідні member/album при валідному group -> null", () => {
    const r = parseCollectionParams({ group: G, member: "x", album: "y" });
    expect([r.groupId, r.memberId, r.albumId]).toEqual([G, null, null]);
  });

  it("порожні масиви де очікується одне значення", () => {
    expect(parseCollectionParams({ group: [], q: [], sort: [], page: [], dup: [], tag: [] })).toEqual(
      DEFAULTS,
    );
  });

  it("масив: береться лише перше значення, навіть якщо воно сміття", () => {
    expect(parseCollectionParams({ group: ["x", G] }).groupId).toBeNull();
    expect(parseCollectionParams({ q: ["a", "b"] }).q).toBe("a");
    expect(parseCollectionParams({ sort: ["old", "qty"] }).sort).toBe("old");
    expect(parseCollectionParams({ sort: ["bogus", "old"] }).sort).toBe("new");
    expect(parseCollectionParams({ page: ["3", "4"] }).page).toBe(3);
    expect(parseCollectionParams({ page: ["x", "4"] }).page).toBe(1);
  });
});

describe("parseCollectionParams: tag", () => {
  it("повторювані й дубльовані (різний регістр) -> унікальні, порядок першої появи", () => {
    expect(
      parseCollectionParams({ tag: [T2, T1, T2.toUpperCase(), T1, T2] }).tagIds,
    ).toEqual([T2, T1]);
  });

  it("рівно 20 унікальних лишається, 21+ обрізається до перших 20", () => {
    const ids = Array.from(
      { length: 30 },
      (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    );
    expect(parseCollectionParams({ tag: ids.slice(0, 20) }).tagIds).toEqual(ids.slice(0, 20));
    expect(parseCollectionParams({ tag: ids }).tagIds).toEqual(ids.slice(0, 20));
  });

  it("сміття не з'їдає ліміт, дублікати не з'їдають ліміт", () => {
    const ids = Array.from(
      { length: 22 },
      (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    );
    const mixed = ["x", ids[0], ids[0], "y", ...ids.slice(1)];
    expect(parseCollectionParams({ tag: mixed }).tagIds).toEqual(ids.slice(0, 20));
  });

  it("величезний масив сміття не кидає і дає []", () => {
    const junk = Array.from({ length: 50000 }, () => "zzz");
    expect(parseCollectionParams({ tag: junk }).tagIds).toEqual([]);
  });

  it("tag як кома-список не парситься як кілька", () => {
    expect(parseCollectionParams({ tag: `${T1},${T2}` }).tagIds).toEqual([]);
  });
});

describe("parseCollectionParams: q", () => {
  it("лише * -> null; лише пробіли/таби/nbsp-подібні -> null", () => {
    expect(parseCollectionParams({ q: "***" }).q).toBeNull();
    expect(parseCollectionParams({ q: " \t\n " }).q).toBeNull();
    expect(parseCollectionParams({ q: " * * " }).q).toBeNull();
  });

  it("спецсимволи LIKE/PostgREST лишаються (екранує builder)", () => {
    const s = "a%b_c\\d,e(f)g.h:i";
    expect(parseCollectionParams({ q: s }).q).toBe(s);
  });

  it("* всередині видаляється й пробіли знову схлопуються", () => {
    expect(parseCollectionParams({ q: "a * b" }).q).toBe("a b");
    expect(parseCollectionParams({ q: "*a*" }).q).toBe("a");
  });

  it("ліміт довжини: рівно MAX лишається, MAX+1 обрізається, без пробілу в кінці", () => {
    expect([...parseCollectionParams({ q: "x".repeat(MAX_Q_LENGTH) }).q!]).toHaveLength(MAX_Q_LENGTH);
    expect([...parseCollectionParams({ q: "x".repeat(MAX_Q_LENGTH + 1) }).q!]).toHaveLength(
      MAX_Q_LENGTH,
    );
    const q = parseCollectionParams({ q: "x".repeat(MAX_Q_LENGTH - 1) + " yyy" }).q!;
    expect(q.endsWith(" ")).toBe(false);
    expect([...q].length).toBeLessThanOrEqual(MAX_Q_LENGTH);
  });

  it("дуже довгий q (1 МБ) обрізається без винятку", () => {
    const q = parseCollectionParams({ q: "я".repeat(1_000_000) }).q!;
    expect([...q]).toHaveLength(MAX_Q_LENGTH);
  });
});

describe("parseCollectionParams: dup / sort / page", () => {
  it("dup: усе, крім точного '1' -> false", () => {
    for (const v of ["", "01", "1 ", " 1", "true", "on", "yes", "2", "-1", "1.0", ["0", "1"], ["x"]]) {
      expect(parseCollectionParams({ dup: v }).dup, JSON.stringify(v)).toBe(false);
    }
    expect(parseCollectionParams({ dup: ["1", "0"] }).dup).toBe(true);
  });

  it("sort: прототипні ключі й регістр -> new", () => {
    for (const v of ["constructor", "__proto__", "toString", "hasOwnProperty", "Old", "old ", " old"]) {
      expect(parseCollectionParams({ sort: v }).sort, v).toBe("new");
    }
  });

  it("page: межі та сміття", () => {
    const bad = ["0", "-1", "+1", "1.5", "1.0", "1e3", "0x10", " 1", "1 ", "٣", "99999", "100000", "999999", "12345678901234567890", "NaN", "Infinity"];
    for (const p of bad) {
      expect(parseCollectionParams({ page: p }).page, p).toBe(1);
    }
    expect(parseCollectionParams({ page: "1" }).page).toBe(1);
    expect(parseCollectionParams({ page: "9999" }).page).toBe(9999);
    expect(parseCollectionParams({ page: "10000" }).page).toBe(10000);
    expect(parseCollectionParams({ page: "10001" }).page).toBe(1);
  });

  it("page з ведучими нулями нормалізується до числа", () => {
    expect(parseCollectionParams({ page: "007" }).page).toBe(7);
    expect(parseCollectionParams({ page: "00000" }).page).toBe(1);
  });
});

describe("sanitizeCollectionFilters: додатково", () => {
  const known = {
    groupIds: new Set([G]),
    selected: { members: [{ id: M }], albums: [{ id: A }] },
    tagIds: new Set([T1]),
  };

  it("учасниця й альбом іншої групи -> обидва null", () => {
    const r = sanitizeCollectionFilters(
      { ...DEFAULTS, groupId: G, memberId: M2, albumId: A2 },
      known,
    );
    expect([r.groupId, r.memberId, r.albumId]).toEqual([G, null, null]);
  });

  it("група відома, але selected = null (дані не завантажились) -> все скинуто", () => {
    const r = sanitizeCollectionFilters(
      { ...DEFAULTS, groupId: G, memberId: M, albumId: A },
      { ...known, selected: null },
    );
    expect([r.groupId, r.memberId, r.albumId]).toEqual([null, null, null]);
  });

  it("група не з відомих, хоч selected є -> скинуто разом з member/album", () => {
    const r = sanitizeCollectionFilters(
      { ...DEFAULTS, groupId: G2, memberId: M, albumId: A },
      known,
    );
    expect([r.groupId, r.memberId, r.albumId]).toEqual([null, null, null]);
  });

  it("member/album без групи не з'являються з нізвідки; решта полів незмінна", () => {
    const f = { ...DEFAULTS, memberId: M, albumId: A, q: "x", dup: true, sort: "qty" as const, page: 5 };
    const r = sanitizeCollectionFilters(f, known);
    expect([r.groupId, r.memberId, r.albumId]).toEqual([null, null, null]);
    expect(r).toMatchObject({ q: "x", dup: true, sort: "qty", page: 5 });
  });

  it("не мутує вхідні фільтри", () => {
    const f = { ...DEFAULTS, tagIds: [T1, T2] };
    sanitizeCollectionFilters(f, known);
    expect(f.tagIds).toEqual([T1, T2]);
  });
});

describe("buildCollectionHref: канонічність і стабільність", () => {
  const full: CollectionFilters = {
    groupId: G,
    memberId: M,
    albumId: A,
    tagIds: [T1, T2],
    q: "Winter POB",
    dup: true,
    status: "owned",
    sort: "qty",
    page: 2,
  };

  it("однакові фільтри -> однаковий URL, незалежно від порядку ключів в об'єкті", () => {
    const shuffled: CollectionFilters = {
      page: 2,
      sort: "qty",
      dup: true,
      status: "owned",
      q: "Winter POB",
      tagIds: [T1, T2],
      albumId: A,
      memberId: M,
      groupId: G,
    };
    expect(buildCollectionHref("/cards", shuffled)).toBe(buildCollectionHref("/cards", full));
  });

  it("URL -> parse -> URL ідемпотентний (канонічна форма)", () => {
    const href = buildCollectionHref("/cards", full);
    expect(buildCollectionHref("/cards", reparse(href))).toBe(href);
    // неканонічний вхід нормалізується
    const messy = `/cards?page=2&sort=qty&dup=1&q=Winter++POB&tag=${T1.toUpperCase()}&tag=${T2}&tag=${T1}&album=${A}&member=${M}&group=${G}&foo=bar&sort=old`;
    expect(buildCollectionHref("/cards", reparse(messy))).toBe(href);
  });

  it("дефолти пропускаються: sort=new, page=1, dup=false, q=null, порожні", () => {
    expect(buildCollectionHref("/cards", { ...DEFAULTS, sort: "new", page: 1 })).toBe("/cards");
    expect(buildCollectionHref("/cards", { ...DEFAULTS, q: "" })).toBe("/cards");
    const href = buildCollectionHref("/cards", { ...DEFAULTS, dup: true });
    expect(href).toBe("/cards?dup=1");
    expect(href).not.toMatch(/sort=|page=|group=|q=/);
  });

  it("basePath використовується як є (для /u/[username]/collection)", () => {
    expect(buildCollectionHref("/u/anna/collection", { ...DEFAULTS, page: 2 })).toBe(
      "/u/anna/collection?page=2",
    );
  });

  it("q зі спецсимволами проходить roundtrip і не ламає структуру URL", () => {
    const q = "50% off_&=#?+ \\ ,(). :а";
    const href = buildCollectionHref("/cards", { ...DEFAULTS, q });
    const sp = new URL(href, "http://x").searchParams;
    expect([...sp.keys()]).toEqual(["q"]);
    expect(reparse(href).q).toBe("50% off_&=#?+ \\ ,(). :а");
  });

  it("теги в URL відсортовані: однакові множини дають однаковий URL", () => {
    expect(buildCollectionHref("/cards", { ...DEFAULTS, tagIds: [T2, T1] })).toBe(
      `/cards?tag=${T1}&tag=${T2}`,
    );
    expect(buildCollectionHref("/cards", { ...DEFAULTS, tagIds: [T1, T2] })).toBe(
      buildCollectionHref("/cards", { ...DEFAULTS, tagIds: [T2, T1] }),
    );
  });
});

describe("buildCollectionHref: patch", () => {
  const f: CollectionFilters = {
    groupId: G,
    memberId: M,
    albumId: A,
    tagIds: [T1],
    q: "x",
    dup: true,
    status: "owned",
    sort: "old",
    page: 4,
  };

  it("зміна групи скидає member, album і page; зберігає решту", () => {
    const r = reparse(buildCollectionHref("/cards", f, { groupId: G2 }));
    expect(r).toEqual({ ...f, groupId: G2, memberId: null, albumId: null, page: 1 });
  });

  it("зміна групи з явними member/album у patch -> вони зберігаються", () => {
    const r = reparse(buildCollectionHref("/cards", f, { groupId: G2, memberId: M2, albumId: A2 }));
    expect([r.groupId, r.memberId, r.albumId, r.page]).toEqual([G2, M2, A2, 1]);
  });

  it("patch з тією ж групою не скидає member/album/page", () => {
    expect(reparse(buildCollectionHref("/cards", f, { groupId: G }))).toEqual(f);
  });

  it("кожна зміна фільтра/сортування скидає page", () => {
    const patches: Partial<CollectionFilters>[] = [
      { memberId: null },
      { albumId: A2 },
      { tagIds: [] },
      { tagIds: [T1, T2] },
      { q: "y" },
      { q: null },
      { dup: false },
      { sort: "new" },
    ];
    for (const p of patches) {
      expect(reparse(buildCollectionHref("/cards", f, p)).page, JSON.stringify(p)).toBe(1);
    }
  });

  it("patch з явним page лишає цей page; patch без реальних змін лишає поточний", () => {
    expect(reparse(buildCollectionHref("/cards", f, { q: "y", page: 3 })).page).toBe(3);
    expect(reparse(buildCollectionHref("/cards", f, { q: "x" })).page).toBe(4);
    expect(reparse(buildCollectionHref("/cards", f, {})).page).toBe(4);
  });

  it("patch не мутує вихідні фільтри", () => {
    const copy = structuredClone(f);
    buildCollectionHref("/cards", f, { groupId: G2, tagIds: [] });
    expect(f).toEqual(copy);
  });
});

describe("filtersFromFormData: додатково", () => {
  it("page завжди 1; сміття й порожні поля ігноруються; File-значення ігнорується", () => {
    const fd = new FormData();
    fd.set("group", "abc");
    fd.set("member", M);
    fd.set("page", "5");
    fd.set("sort", "old");
    fd.set("dup", "1");
    fd.append("tag", T1);
    fd.append("tag", "junk");
    fd.append("tag", T1);
    fd.set("q", "   ");
    const f = filtersFromFormData(fd);
    expect(f).toEqual({ ...DEFAULTS, sort: "old", dup: true, tagIds: [T1] });
  });

  it("група змінена в формі + стара учасниця -> учасниця збережена парсером (відсікає sanitize)", () => {
    const fd = new FormData();
    fd.set("group", G2);
    fd.set("member", M);
    const f = filtersFromFormData(fd);
    expect([f.groupId, f.memberId]).toEqual([G2, M]);
    const s = sanitizeCollectionFilters(f, {
      groupIds: new Set([G2]),
      selected: { members: [], albums: [] },
      tagIds: new Set(),
    });
    expect(s.memberId).toBeNull();
  });
});
