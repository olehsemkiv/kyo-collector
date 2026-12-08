import { PostgrestClient } from "@supabase/postgrest-js";
import { describe, expect, it } from "vitest";
import { scopeFilters } from "./query-helpers";

const IVE = "11111111-1111-4111-8111-111111111111";
const ITZY = "22222222-2222-4222-8222-222222222222";
const SOLO = "99999999-9999-4999-8999-999999999999";
const GAEUL = "33333333-3333-4333-8333-333333333333";
const REI = "44444444-4444-4444-8444-444444444444";
const YEJI = "55555555-5555-4555-8555-555555555555";
const ALB_IVE = "66666666-6666-4666-8666-666666666666";
const ALB_ITZY = "77777777-7777-4777-8777-777777777777";
const OWNER = "00000000-0000-4000-8000-000000000000";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const memberGroup = new Map([
  [GAEUL, IVE],
  [REI, IVE],
  [YEJI, ITZY],
]);
const albumGroup = new Map([
  [ALB_IVE, IVE],
  [ALB_ITZY, ITZY],
]);

type F = { groupIds: string[]; memberIds: string[]; albumIds: string[] };
const f = (p: Partial<F>): F => ({ groupIds: [], memberIds: [], albumIds: [], ...p });

/** Ті самі виклики, що й applyFilters у queries.ts. */
async function capture(filters: F, scope: "collection" | "catalog" = "collection"): Promise<URL> {
  let seen: URL | null = null;
  const client = new PostgrestClient("http://pg.test", {
    fetch: (async (input: RequestInfo | URL) => {
      seen = new URL(typeof input === "string" ? input : input.toString());
      return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
    }) as typeof fetch,
  });
  let q = client.from(scope === "collection" ? "collection_cards" : "catalog_cards").select("id", { count: "exact" });
  if (scope === "collection") q = q.eq("owner_id", OWNER).in("status", ["have", "shipping"]);
  for (const op of scopeFilters(filters, memberGroup, albumGroup)) {
    q = op.op === "in" ? q.in(op.column, op.values) : op.op === "ov" ? q.overlaps(op.column, op.values) : q.or(op.expr);
  }
  await q;
  return seen!;
}

describe("scopeFilters (операції)", () => {
  it("без гуртів нічого не фільтрує, навіть з учасницями й альбомами", () => {
    expect(scopeFilters(f({}), memberGroup, albumGroup)).toEqual([]);
    expect(scopeFilters(f({ memberIds: [GAEUL], albumIds: [ALB_IVE] }), memberGroup, albumGroup)).toEqual([]);
  });

  it("лише гурти -> один in(group_id)", () => {
    expect(scopeFilters(f({ groupIds: [IVE, ITZY] }), memberGroup, albumGroup)).toEqual([
      { op: "in", column: "group_id", values: [IVE, ITZY] },
    ]);
  });

  it("IVE + ITZY + Gaeul(IVE): учасниця уточнює лише свій гурт", () => {
    expect(scopeFilters(f({ groupIds: [IVE, ITZY], memberIds: [GAEUL] }), memberGroup, albumGroup)).toEqual([
      { op: "in", column: "group_id", values: [IVE, ITZY] },
      { op: "or", expr: `member_ids.ov."{${GAEUL}}",group_id.in.(${ITZY})` },
    ]);
  });

  it("учасниці в усіх вибраних гуртах -> звичайний in(member_id) без or", () => {
    const ops = scopeFilters(f({ groupIds: [IVE, ITZY], memberIds: [GAEUL, YEJI] }), memberGroup, albumGroup);
    expect(ops).toEqual([
      { op: "in", column: "group_id", values: [IVE, ITZY] },
      { op: "ov", column: "member_ids", values: [GAEUL, YEJI] },
    ]);
  });

  it("учасниця або альбом гурту поза groupIds ігнорується", () => {
    expect(scopeFilters(f({ groupIds: [IVE], memberIds: [YEJI], albumIds: [ALB_ITZY] }), memberGroup, albumGroup)).toEqual([
      { op: "in", column: "group_id", values: [IVE] },
    ]);
    expect(scopeFilters(f({ groupIds: [IVE], memberIds: [SOLO] }), memberGroup, albumGroup)).toEqual([
      { op: "in", column: "group_id", values: [IVE] },
    ]);
  });

  it("верхній регістр нормалізується, дублікати прибираються", () => {
    const ops = scopeFilters(f({ groupIds: [IVE.toUpperCase(), IVE] }), memberGroup, albumGroup);
    expect(ops).toEqual([{ op: "in", column: "group_id", values: [IVE] }]);
  });
});

describe("scopeFilters через PostgREST-клієнт", () => {
  it("лише гурти -> один group_id=in.(…)", async () => {
    const url = await capture(f({ groupIds: [IVE, ITZY] }));
    expect(url.searchParams.get("group_id")).toBe(`in.(${IVE},${ITZY})`);
    expect(url.searchParams.has("or")).toBe(false);
  });

  it("IVE + ITZY + Gaeul -> group_id=in.(IVE,ITZY) і or=(member_ids.ov.{Gaeul} у лапках, group_id.in.(ITZY))", async () => {
    const url = await capture(f({ groupIds: [IVE, ITZY], memberIds: [GAEUL] }));
    expect(url.searchParams.get("group_id")).toBe(`in.(${IVE},${ITZY})`);
    expect(url.searchParams.getAll("or")).toEqual([`(member_ids.ov."{${GAEUL}}",group_id.in.(${ITZY}))`]);
  });

  it("учасниці в усіх вибраних гуртах -> member_id=in.(…) без or", async () => {
    const url = await capture(f({ groupIds: [IVE, ITZY], memberIds: [GAEUL, YEJI] }));
    expect(url.searchParams.get("member_ids")).toBe(`ov.{${GAEUL},${YEJI}}`);
    expect(url.searchParams.has("or")).toBe(false);
  });

  it("учасниці + альбоми -> два окремі or= (AND між ними)", async () => {
    const url = await capture(f({ groupIds: [IVE, ITZY], memberIds: [GAEUL], albumIds: [ALB_ITZY] }));
    expect(url.searchParams.getAll("or")).toEqual([
      `(member_ids.ov."{${GAEUL}}",group_id.in.(${ITZY}))`,
      `(album_id.in.(${ALB_ITZY}),group_id.in.(${IVE}))`,
    ]);
  });

  it("у URL лише очікувані ключі, значення — лише uuid", async () => {
    const url = await capture(f({ groupIds: [IVE, ITZY], memberIds: [GAEUL], albumIds: [ALB_ITZY] }));
    expect([...new Set(url.searchParams.keys())].sort()).toEqual(["or", "group_id", "owner_id", "select", "status"].sort());
    const ids = (v: string) => v.match(/[0-9a-f-]{36}|[^\s(),.{}"]+/g) ?? [];
    const orOps = new Set(["member_ids", "album_id", "group_id", "in", "ov"]);
    for (const expr of url.searchParams.getAll("or")) {
      for (const token of ids(expr)) expect(UUID.test(token) || orOps.has(token), token).toBe(true);
    }
    expect(url.searchParams.get("owner_id")).toBe(`eq.${OWNER}`);
  });

  it("каталожний scope — без owner_id і status", async () => {
    const url = await capture(f({ groupIds: [IVE], memberIds: [GAEUL] }), "catalog");
    expect(url.searchParams.has("owner_id")).toBe(false);
    expect(url.searchParams.has("status")).toBe(false);
    expect(url.searchParams.get("group_id")).toBe(`in.(${IVE})`);
    expect(url.searchParams.get("member_ids")).toBe(`ov.{${GAEUL}}`);
  });
});

describe("scopeFilters: учасниці через member_ids (юніти)", () => {
  it("тип операції ov на member_ids, значення лише uuid", () => {
    const ops = scopeFilters(f({ groupIds: [IVE], memberIds: [GAEUL, REI, "not-uuid"] }), memberGroup, albumGroup);
    expect(ops).toContainEqual({ op: "ov", column: "member_ids", values: [GAEUL, REI] });
  });
  it("PostgREST: member_ids=ov.{a,b}", async () => {
    const url = await capture(f({ groupIds: [IVE], memberIds: [GAEUL, REI] }));
    expect(url.searchParams.get("member_ids")).toBe(`ov.{${GAEUL},${REI}}`);
  });
  it("or з лапками для змішаного вибору", async () => {
    const url = await capture(f({ groupIds: [IVE, ITZY], memberIds: [GAEUL, REI] }));
    expect(url.searchParams.getAll("or")).toEqual([`(member_ids.ov."{${GAEUL},${REI}}",group_id.in.(${ITZY}))`]);
  });
  it("учасниця чужого гурту відкидається", () => {
    const ops = scopeFilters(f({ groupIds: [IVE], memberIds: [YEJI] }), memberGroup, albumGroup);
    expect(ops.some((o) => o.op === "ov" || o.op === "or")).toBe(false);
  });
});

