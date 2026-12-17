import { PostgrestClient } from "@supabase/postgrest-js";
import { describe, expect, it } from "vitest";
import { moveActive, typeahead } from "@/components/ui/select-menu-logic";
import {
  buildCollectionHref,
  collectionGroupHref,
  filtersFromFormData,
  MAX_ID_FILTERS,
  parseCollectionParams,
  sanitizeCollectionFilters,
  withoutGroups,
} from "./params";
import { captionPattern, scopeFilters } from "./query-helpers";

const u = (n: number) => `${String(n).repeat(8)}-${String(n).repeat(4)}-4${String(n).repeat(3)}-8${String(n).repeat(3)}-${String(n).repeat(12)}`;
const IVE = u(1), ITZY = u(2), GAEUL = u(3), REI = u(4), YEJI = u(5), A_IVE = u(6), A_ITZY = u(7), T1 = u(8), T2 = u(9);
const mg = new Map([[GAEUL, IVE], [REI, IVE], [YEJI, ITZY]]);
const ag = new Map([[A_IVE, IVE], [A_ITZY, ITZY]]);
const F = (p: object) => ({ groupIds: [], memberIds: [], albumIds: [], ...p }) as { groupIds: string[]; memberIds: string[]; albumIds: string[] };

/** Ті самі виклики, що й applyFilters у queries.ts (з тегами та q). */
async function url(f: ReturnType<typeof F>, tagIds: string[] = [], q?: string): Promise<URL> {
  let seen: URL | null = null;
  const client = new PostgrestClient("http://pg.test", {
    fetch: (async (i: RequestInfo | URL) => {
      seen = new URL(typeof i === "string" ? i : i.toString());
      return new Response("[]", { headers: { "content-type": "application/json" } });
    }) as typeof fetch,
  });
  let qb = client.from("catalog_cards").select("id");
  for (const op of scopeFilters(f, mg, ag)) qb = op.op === "in" ? qb.in(op.column, op.values) : op.op === "ov" ? qb.overlaps(op.column, op.values) : qb.or(op.expr);
  if (tagIds.length) qb = qb.overlaps("tag_ids", tagIds);
  if (q) qb = qb.ilike("caption", captionPattern(q));
  await qb;
  return seen!;
}

describe("parse: повторювані group/member/album", () => {
  it("старий одиночний ?group= (рядок) і масив з одного", () => {
    expect(parseCollectionParams({ group: IVE, member: GAEUL }).groupIds).toEqual([IVE]);
    expect(parseCollectionParams({ group: IVE, member: GAEUL }).memberIds).toEqual([GAEUL]);
    expect(parseCollectionParams({ group: [IVE] })).toEqual(parseCollectionParams({ group: IVE }));
  });
  it("порожні рядки, пробіли, не-uuid, uuid із суфіксом/префіксом відкидаються", () => {
    const r = parseCollectionParams({ group: ["", " ", "abc", `${IVE}x`, ` ${IVE}`, IVE, `${ITZY};drop`] });
    expect(r.groupIds).toEqual([IVE]);
    expect(parseCollectionParams({ group: "" }).groupIds).toEqual([]);
  });
  it("змішаний регістр дедуплікується з першою появою; member/album теж", () => {
    const r = parseCollectionParams({
      group: [ITZY.toUpperCase(), IVE, ITZY],
      member: [GAEUL.toUpperCase(), GAEUL],
      album: [A_IVE.toUpperCase(), A_IVE],
    });
    expect(r.groupIds).toEqual([ITZY, IVE]);
    expect(r.memberIds).toEqual([GAEUL]);
    expect(r.albumIds).toEqual([A_IVE]);
  });
  it(">20: кожен список окремо обрізається до MAX_ID_FILTERS", () => {
    const ids = Array.from({ length: 30 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
    const r = parseCollectionParams({ group: ids, member: ids, album: ids });
    expect(r.groupIds).toEqual(ids.slice(0, MAX_ID_FILTERS));
    expect(r.memberIds).toHaveLength(MAX_ID_FILTERS);
    expect(r.albumIds).toHaveLength(MAX_ID_FILTERS);
  });
  it("round-trip: build -> parse дає ті самі фільтри (канонічний, відсортований href)", () => {
    const f = { ...parseCollectionParams({}), groupIds: [ITZY, IVE], memberIds: [GAEUL], albumIds: [A_ITZY], tagIds: [T2, T1] };
    const href = buildCollectionHref("/cards", f);
    const sp = new URL(href, "http://x").searchParams;
    const back = parseCollectionParams({ group: sp.getAll("group"), member: sp.getAll("member"), album: sp.getAll("album"), tag: sp.getAll("tag") });
    expect(new Set(back.groupIds)).toEqual(new Set(f.groupIds));
    expect(back.memberIds).toEqual([GAEUL]);
    expect(buildCollectionHref("/cards", back)).toBe(href);
  });
  it("filtersFromFormData: кілька hidden group, дублікати й сміття", () => {
    const fd = new FormData();
    for (const v of [IVE, IVE.toUpperCase(), "zzz", ITZY]) fd.append("group", v);
    fd.append("member", GAEUL);
    expect(filtersFromFormData(fd).groupIds).toEqual([IVE, ITZY]);
    expect(filtersFromFormData(fd).memberIds).toEqual([GAEUL]);
  });
});

describe("sanitizeCollectionFilters: власник учасниці/альбому", () => {
  const known = {
    groupIds: new Set([IVE, ITZY]),
    members: [{ id: GAEUL, group_id: IVE }, { id: YEJI, group_id: ITZY }],
    albums: [{ id: A_IVE, group_id: IVE }, { id: A_ITZY, group_id: ITZY }],
    tagIds: new Set<string>(),
  };
  const base = parseCollectionParams({});
  it("учасниця без свого гурту серед вибраних відкидається (навіть якщо чужий гурт вибрано)", () => {
    const r = sanitizeCollectionFilters({ ...base, groupIds: [IVE], memberIds: [GAEUL, YEJI] }, known);
    expect(r.memberIds).toEqual([GAEUL]);
  });
  it("альбом іншого гурту відкидається, свого лишається", () => {
    const r = sanitizeCollectionFilters({ ...base, groupIds: [ITZY], albumIds: [A_IVE, A_ITZY] }, known);
    expect(r.albumIds).toEqual([A_ITZY]);
  });
  it("невідомий гурт знімає і його учасниць", () => {
    const r = sanitizeCollectionFilters({ ...base, groupIds: [u(7)], memberIds: [GAEUL] }, known);
    expect([r.groupIds, r.memberIds]).toEqual([[], []]);
  });
  it("учасниця соло-виконавця відкидається (невидимий фільтр), альбоми лишаються", () => {
    const r = sanitizeCollectionFilters(
      { ...base, groupIds: [ITZY], memberIds: [YEJI], albumIds: [A_ITZY] },
      { ...known, soloGroupIds: new Set([ITZY]) },
    );
    expect(r.groupIds).toEqual([ITZY]);
    expect(r.memberIds).toEqual([]);
    expect(r.albumIds).toEqual([A_ITZY]);
  });
  it("учасниця з невідомим власником відкидається", () => {
    expect(sanitizeCollectionFilters({ ...base, groupIds: [IVE], memberIds: [REI] }, known).memberIds).toEqual([]);
  });
});

describe("scopeFilters: точні параметри PostgREST", () => {
  it("лише гурти", async () => {
    const x = await url(F({ groupIds: [IVE, ITZY] }));
    expect(x.searchParams.get("group_id")).toBe(`in.(${IVE},${ITZY})`);
    expect([...x.searchParams.keys()].sort()).toEqual(["group_id", "select"]);
  });
  it("гурти + учасниця одного гурту (IVE+Gaeul, без ITZY у групах): in(member_id), без or", async () => {
    const x = await url(F({ groupIds: [IVE], memberIds: [GAEUL, REI] }));
    expect(x.searchParams.get("member_ids")).toBe(`ov.{${GAEUL},${REI}}`);
    expect(x.searchParams.has("or")).toBe(false);
  });
  it("кілька учасниць одного з двох гуртів -> один or", async () => {
    const x = await url(F({ groupIds: [IVE, ITZY], memberIds: [GAEUL, REI] }));
    expect(x.searchParams.getAll("or")).toEqual([`(member_ids.ov."{${GAEUL},${REI}}",group_id.in.(${ITZY}))`]);
  });
  it("учасниці двох гуртів -> member_id=in без or", async () => {
    const x = await url(F({ groupIds: [IVE, ITZY], memberIds: [GAEUL, YEJI] }));
    expect(x.searchParams.get("member_ids")).toBe(`ov.{${GAEUL},${YEJI}}`);
    expect(x.searchParams.has("or")).toBe(false);
  });
  it("учасниця + альбом одного гурту (один гурт) -> два in", async () => {
    const x = await url(F({ groupIds: [IVE], memberIds: [GAEUL], albumIds: [A_IVE] }));
    expect(x.searchParams.get("member_ids")).toBe(`ov.{${GAEUL}}`);
    expect(x.searchParams.get("album_id")).toBe(`in.(${A_IVE})`);
  });
  it("учасниця IVE + альбом ITZY при двох гуртах -> два or, кожен з іншим «вільним» гуртом", async () => {
    const x = await url(F({ groupIds: [IVE, ITZY], memberIds: [GAEUL], albumIds: [A_ITZY] }));
    expect(x.searchParams.getAll("or")).toEqual([
      `(member_ids.ov."{${GAEUL}}",group_id.in.(${ITZY}))`,
      `(album_id.in.(${A_ITZY}),group_id.in.(${IVE}))`,
    ]);
  });
  it("з тегами й q: overlaps окремим параметром, or не зачеплено", async () => {
    const x = await url(F({ groupIds: [IVE, ITZY], memberIds: [GAEUL] }), [T1, T2], "a,b)");
    expect(x.searchParams.get("tag_ids")).toBe(`ov.{${T1},${T2}}`);
    expect(x.searchParams.getAll("or")).toHaveLength(1);
    expect(x.searchParams.get("caption")).toMatch(/^ilike\./);
  });
  it("ін'єкційні значення в id та в мапах власників не потрапляють у запит", async () => {
    const evil = ["x),or(id.eq.1", "a,b}", `${GAEUL}),group_id.in.(${IVE}`, "*", ""];
    const evilMg = new Map([[GAEUL, `${IVE}),or(id.gt.0`], [REI, IVE]]);
    expect(scopeFilters(F({ groupIds: evil, memberIds: evil }), mg, ag)).toEqual([]);
    expect(scopeFilters(F({ groupIds: [IVE], memberIds: [GAEUL] }), evilMg, ag)).toEqual([
      { op: "in", column: "group_id", values: [IVE] },
    ]);
    const x = await url(F({ groupIds: [IVE, ...evil], memberIds: [...evil, GAEUL] }));
    expect(x.searchParams.get("group_id")).toBe(`in.(${IVE})`);
    expect(x.searchParams.get("member_ids")).toBe(`ov.{${GAEUL}}`);
    expect(x.searchParams.has("or")).toBe(false);
  });
});

describe("collectionGroupHref і withoutGroups", () => {
  it("/cards і /catalog: група + учасниця + альбом + статус; порожні/null опції ігноруються", () => {
    expect(collectionGroupHref("/cards", IVE, { memberId: GAEUL, albumId: A_IVE, status: "shipping" })).toBe(
      `/cards?group=${IVE}&member=${GAEUL}&album=${A_IVE}&status=shipping`,
    );
    expect(collectionGroupHref("/catalog", IVE, { memberId: "", albumId: null })).toBe(`/catalog?group=${IVE}`);
    expect(collectionGroupHref("/cards", IVE, { status: "owned" })).toBe(`/cards?group=${IVE}`);
  });
  it("collectionGroupHref переносить теги", () => {
    const T = "33333333-3333-4333-8333-333333333333";
    expect(collectionGroupHref("/cards", IVE, { tagIds: [T] })).toBe(`/cards?group=${IVE}&tag=${T}`);
  });
  it("посилання парситься назад у ті самі фільтри", () => {
    const sp = new URL(collectionGroupHref("/catalog", IVE, { memberId: GAEUL }), "http://x").searchParams;
    const p = parseCollectionParams({ group: sp.getAll("group"), member: sp.getAll("member") }, { mode: "catalog" });
    expect([p.groupIds, p.memberIds]).toEqual([[IVE], [GAEUL]]);
  });
  it("зняття гурту (логіка чипа): учасниця/альбом невідомого власника лишаються лише при інших гуртах", () => {
    const f = { ...parseCollectionParams({}), groupIds: [IVE, ITZY], memberIds: [GAEUL, YEJI], albumIds: [A_IVE, A_ITZY] };
    const owner = { memberGroup: mg, albumGroup: ag };
    const href = buildCollectionHref("/cards", withoutGroups(f, [IVE, ITZY], owner));
    expect(href).toBe("/cards");
    const one = new URL(buildCollectionHref("/cards", withoutGroups(f, [ITZY], owner)), "http://x").searchParams;
    expect([one.getAll("group"), one.getAll("member"), one.getAll("album")]).toEqual([[IVE], [GAEUL], [A_IVE]]);
  });
});

describe("moveActive / typeahead: крайові", () => {
  it("count=1: усі клавіші дають 0", () => {
    for (const k of ["ArrowDown", "ArrowUp", "Home", "End", "PageDown", "PageUp"]) expect(moveActive(k, 0, 1)).toBe(0);
  });
  it("від'ємний/поза діапазоном activeIndex обмежується", () => {
    expect(moveActive("ArrowDown", 99, 3)).toBe(2);
    expect(moveActive("ArrowUp", 99, 3)).toBe(2);
    expect(moveActive("PageUp", -1, 3)).toBe(2);
    expect(moveActive("Home", -1, 0)).toBe(-1);
    expect(moveActive("ArrowDown", 0, -5)).toBe(-1);
  });
  it("typeahead: fromIndex поза межами, один елемент, пробіл, емодзі", () => {
    expect(typeahead("a", ["Alpha"], 0)).toBe(0);
    expect(typeahead("a", ["Alpha", "Beta"], 99)).toBe(0);
    expect(typeahead("b", ["Alpha", "Beta"], -50)).toBe(1);
    expect(typeahead(" ", ["Alpha", " x"], 0)).toBe(1);
    expect(typeahead("😀", ["a", "😀 smile"], 0)).toBe(1);
    expect(typeahead("aaa", ["Aa", "Ab", "Ac"], 0)).toBe(1);
  });
});
