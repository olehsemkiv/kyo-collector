import { PostgrestClient } from "@supabase/postgrest-js";
import { describe, expect, it } from "vitest";
import {
  buildCollectionHref,
  filtersFromFormData,
  parseCollectionParams,
  sanitizeCollectionFilters,
  withoutGroups,
} from "./params";
import { scopeFilters, type ScopeOp } from "./query-helpers";

const IVE = "11111111-1111-4111-8111-111111111111";
const ITZY = "22222222-2222-4222-8222-222222222222";
const AESPA = "33333333-3333-4333-8333-333333333333";
const A_IVE = "66666666-6666-4666-8666-666666666666";
const A_ITZY = "77777777-7777-4777-8777-777777777777";
const albumGroup = new Map([
  [A_IVE, IVE],
  [A_ITZY, ITZY],
]);
const f = (o: Partial<Parameters<typeof scopeFilters>[0]>) => ({
  groupIds: [IVE],
  memberIds: [],
  albumIds: [],
  noAlbumGroupIds: [],
  ...o,
});
const orExpr = (ops: ScopeOp[]) => ops.filter((o) => o.op === "or").map((o) => (o as { expr: string }).expr);

describe("«Інше»: scopeFilters, кілька гуртів/альбомів", () => {
  it("«Інше» в усіх вибраних гуртах -> один and(group in (…), album null), без вільних", () => {
    const ops = scopeFilters(f({ groupIds: [IVE, ITZY], noAlbumGroupIds: [IVE, ITZY] }), new Map(), albumGroup);
    expect(orExpr(ops)).toEqual([`and(group_id.in.(${IVE},${ITZY}),album_id.is.null)`]);
  });
  it("альбом IVE + «Інше» ITZY: обидва гурти уточнені, вільних немає", () => {
    const ops = scopeFilters(
      f({ groupIds: [IVE, ITZY], albumIds: [A_IVE], noAlbumGroupIds: [ITZY] }),
      new Map(),
      albumGroup,
    );
    expect(orExpr(ops)).toEqual([`album_id.in.(${A_IVE}),and(group_id.in.(${ITZY}),album_id.is.null)`]);
  });
  it("альбом IVE + «Інше» IVE + вільні ITZY і AESPA", () => {
    const ops = scopeFilters(
      f({ groupIds: [IVE, ITZY, AESPA], albumIds: [A_IVE], noAlbumGroupIds: [IVE] }),
      new Map(),
      albumGroup,
    );
    expect(orExpr(ops)).toEqual([
      `album_id.in.(${A_IVE}),and(group_id.in.(${IVE}),album_id.is.null),group_id.in.(${ITZY},${AESPA})`,
    ]);
  });
  it("альбом із невибраного гурту не уточнює; «Інше» все одно працює", () => {
    const ops = scopeFilters(f({ groupIds: [IVE], albumIds: [A_ITZY], noAlbumGroupIds: [IVE] }), new Map(), albumGroup);
    expect(orExpr(ops)).toEqual([`and(group_id.in.(${IVE}),album_id.is.null)`]);
  });
  it("верхній регістр uuid нормалізується", () => {
    const ops = scopeFilters(f({ noAlbumGroupIds: [IVE.toUpperCase()] }), new Map(), albumGroup);
    expect(orExpr(ops)).toEqual([`and(group_id.in.(${IVE}),album_id.is.null)`]);
  });
  it("без гуртів «Інше» нічого не дає", () => {
    expect(scopeFilters(f({ groupIds: [], noAlbumGroupIds: [IVE] }), new Map(), albumGroup)).toEqual([]);
  });
  it("дублікати «Інше» не множаться; виклик без noAlbumGroupIds працює як раніше", () => {
    const dup = scopeFilters(f({ noAlbumGroupIds: [IVE, IVE] }), new Map(), albumGroup);
    expect(orExpr(dup)).toEqual([`and(group_id.in.(${IVE}),album_id.is.null)`]);
    const old = { groupIds: [IVE, ITZY], memberIds: [], albumIds: [A_IVE] };
    expect(orExpr(scopeFilters(old, new Map(), albumGroup))).toEqual([`album_id.in.(${A_IVE}),group_id.in.(${ITZY})`]);
  });
});

describe("«Інше»: ін'єкції в or=", () => {
  const evil = [
    `${IVE}),group_id.in.(x`,
    `${IVE})%2Cowner_id.neq.0`,
    `x),or(owner_id.neq.0`,
    `${IVE},${ITZY}`,
    `${IVE}\n`,
    ` ${IVE}`,
    "'; drop table cards;--",
    "*",
  ];
  it("зловмисні значення noAlbumGroupIds/albumIds ніколи не потрапляють у вираз", () => {
    for (const e of evil) {
      const ops = scopeFilters(
        f({ groupIds: [IVE, ITZY], albumIds: [e, A_IVE], noAlbumGroupIds: [e, IVE] }),
        new Map(),
        new Map([...albumGroup, [e, IVE]]),
      );
      for (const o of ops) {
        if (o.op === "or") expect(o.expr, e).toMatch(/^[0-9a-f(),._a-z-]+$/);
        expect(JSON.stringify(o).includes(e), e).toBe(false);
      }
    }
  });
  it("через парсер URL: none:<uuid>),… відкидається", () => {
    const p = parseCollectionParams({ group: IVE, album: [`none:${IVE}),group_id.in.(x`, `none:${IVE},${ITZY}`] });
    expect(p.noAlbumGroupIds).toEqual([]);
    expect(p.albumIds).toEqual([]);
  });
  it("вираз має збалансовані дужки й не містить пробілів/лапок", () => {
    const ops = scopeFilters(
      f({ groupIds: [IVE, ITZY], albumIds: [A_IVE], noAlbumGroupIds: [ITZY] }),
      new Map(),
      albumGroup,
    );
    const e = orExpr(ops)[0];
    expect((e.match(/\(/g) ?? []).length).toBe((e.match(/\)/g) ?? []).length);
    expect(e).not.toMatch(/[\s"'%*]/);
  });
  it("PostgREST: комбінація з трьох гуртів дає один параметр or=", async () => {
    let seen: URL | null = null;
    const client = new PostgrestClient("http://pg.test", {
      fetch: (async (i: RequestInfo | URL) => {
        seen = new URL(typeof i === "string" ? i : i.toString());
        return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
      }) as typeof fetch,
    });
    let q = client.from("catalog_cards").select("id");
    const ops = scopeFilters(
      f({ groupIds: [IVE, ITZY, AESPA], albumIds: [A_IVE], noAlbumGroupIds: [ITZY] }),
      new Map(),
      albumGroup,
    );
    for (const o of ops) q = o.op === "in" ? q.in(o.column, o.values) : o.op === "ov" ? q.overlaps(o.column, o.values) : q.or(o.expr);
    await q;
    expect(seen!.searchParams.getAll("or")).toHaveLength(1);
    expect(seen!.searchParams.getAll("group_id")).toHaveLength(1);
  });
});

describe("«Інше»: параметри", () => {
  it("ліміт токенів спільний з альбомами", () => {
    const groups = Array.from({ length: 40 }, (_, i) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12, "0")}`);
    const p = parseCollectionParams({ group: groups, album: groups.map((g) => `none:${g}`) });
    expect(p.albumIds.length + p.noAlbumGroupIds.length).toBeLessThanOrEqual(20);
  });
  it("filtersFromFormData читає album=none:<gid>", () => {
    const fd = new FormData();
    fd.append("group", IVE);
    fd.append("album", `none:${IVE}`);
    fd.append("album", A_IVE);
    const r = filtersFromFormData(fd, { mode: "collection" });
    expect(r.noAlbumGroupIds).toEqual([IVE]);
    expect(r.albumIds).toEqual([A_IVE]);
  });
  it("buildCollectionHref з patch noAlbumGroupIds скидає сторінку", () => {
    const base = parseCollectionParams({ group: IVE, page: "3" });
    expect(buildCollectionHref("/cards", base, { noAlbumGroupIds: [IVE] })).toBe(`/cards?group=${IVE}&album=none%3A${IVE}`);
  });
  it("sanitize відкидає «Інше» невідомого гурту; withoutGroups знімає лише зняті", () => {
    const raw = { ...parseCollectionParams({ group: [IVE, ITZY] }), noAlbumGroupIds: [IVE, ITZY, AESPA] };
    const known = { groupIds: new Set([IVE]), members: [], albums: [], tagIds: new Set<string>() };
    expect(sanitizeCollectionFilters(raw, known).noAlbumGroupIds).toEqual([IVE]);
    const w = withoutGroups(raw, [IVE], { memberGroup: new Map(), albumGroup: new Map() });
    expect(w.noAlbumGroupIds).toEqual([ITZY, AESPA]);
    expect(w.groupIds).toEqual([ITZY]);
  });
});
