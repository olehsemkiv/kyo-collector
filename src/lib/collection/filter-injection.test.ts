import { PostgrestClient } from "@supabase/postgrest-js";
import { describe, expect, it } from "vitest";
import { parseCollectionParams } from "./params";
import { captionPattern, escapeLike, scopeFilters } from "./query-helpers";

/**
 * Будуємо запит тими ж викликами, що й applyFilters у queries.ts, і перехоплюємо URL,
 * який бачив би PostgREST. Перевіряємо, що користувацький q потрапляє рівно в ОДИН
 * параметр caption=ilike.<pattern> і не створює додаткових фільтрів/or()/and().
 */
async function capture(q: string, extra?: (qb: ReturnType<typeof base>) => unknown): Promise<URL> {
  let seen: URL | null = null;
  const client = new PostgrestClient("http://pg.test", {
    fetch: (async (input: RequestInfo | URL) => {
      seen = new URL(typeof input === "string" ? input : input.toString());
      return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
    }) as typeof fetch,
  });
  function base() {
    return client.from("collection_cards").select("id", { count: "exact" });
  }
  const parsed = parseCollectionParams({ q }).q;
  let qb = base().eq("owner_id", "00000000-0000-4000-8000-000000000000");
  if (parsed) qb = qb.ilike("caption", captionPattern(parsed));
  if (extra) extra(qb);
  await qb;
  return seen!;
}

const NASTY = [
  "a,b",
  "a),b.eq.1",
  "x),or(owner_id.neq.0",
  "a.b:c",
  "(a)",
  "%",
  "_",
  "\\",
  "\\%",
  "100%_\\",
  'quote"s',
  "'; drop table cards;--",
  "&owner_id=neq.0",
  "&select=*",
  "#frag",
  "a=b",
  "🙂 emoji",
  "кирилиця, (дужки)",
];

describe("PostgREST: q не може інʼєктувати фільтри", () => {
  it("жоден nasty-рядок не додає параметрів, окрім caption/owner_id/select", async () => {
    for (const q of NASTY) {
      const url = await capture(q);
      const keys = [...url.searchParams.keys()].sort();
      expect(keys, q).toEqual(["caption", "owner_id", "select"]);
      expect(url.searchParams.get("owner_id"), q).toBe("eq.00000000-0000-4000-8000-000000000000");
      expect(url.searchParams.get("select"), q).toBe("id");
    }
  });

  it("значення caption = ilike.%<escapeLike(q)>% дослівно (без or()/and())", async () => {
    for (const q of NASTY) {
      const parsed = parseCollectionParams({ q }).q;
      if (!parsed) continue;
      const url = await capture(q);
      expect(url.searchParams.get("caption"), q).toBe(`ilike.%${escapeLike(parsed)}%`);
      expect(url.searchParams.has("or")).toBe(false);
      expect(url.searchParams.has("and")).toBe(false);
    }
  });

  it("* видаляється парсером, тож PostgREST-wildcard недосяжний", async () => {
    const url = await capture("a*b");
    expect(url.searchParams.get("caption")).toBe("ilike.%ab%");
    expect(url.searchParams.get("caption")).not.toContain("*");
  });

  it("overlaps для тегів: лише валідні uuid у {…}", () => {
    const T = "44444444-4444-4444-8444-444444444444";
    const ids = parseCollectionParams({ tag: [T, "a,b}", "x),or(id.eq.1"] }).tagIds;
    expect(ids).toEqual([T]);
  });
});

describe("escapeLike: додатково", () => {
  it("порядок екранування: \\ першим, інакше подвійне екранування", () => {
    expect(escapeLike("\\%")).toBe("\\\\\\%");
    expect(escapeLike("%_\\")).toBe("\\%\\_\\\\");
  });
  it("коми, дужки, крапки, двокрапки, зірочка не чіпаються", () => {
    expect(escapeLike("a,b(c).d:e*")).toBe("a,b(c).d:e*");
  });
  it("порожній рядок і юнікод", () => {
    expect(escapeLike("")).toBe("");
    expect(escapeLike("зима_%")).toBe("зима\\_\\%");
  });
  it("кожен спецсимвол LIKE у результаті має екрануючий префікс", () => {
    const out = escapeLike("%_%_\\\\");
    // жодного неекранованого % або _
    expect(/(^|[^\\])(\\\\)*[%_]/.test(out)).toBe(false);
  });
  it("captionPattern огортає у %…% навіть для спецсимволів", () => {
    expect(captionPattern("%")).toBe("%\\%%");
    expect(captionPattern("")).toBe("%%");
  });
});

describe("PostgREST: group/member/album не можуть інʼєктувати фільтри", () => {
  const G = "11111111-1111-4111-8111-111111111111";
  const G2 = "22222222-2222-4222-8222-222222222222";
  const M = "33333333-3333-4333-8333-333333333333";
  const A = "44444444-4444-4444-8444-444444444444";
  const BAD = [
    "x),or(owner_id.neq.0",
    "a,b",
    "1)),group_id.in.(",
    `${G}),owner_id.neq.${G}`,
    "'; drop table cards;--",
    "%00",
    "",
  ];

  it("парсер лишає лише валідні uuid", () => {
    const p = parseCollectionParams({ group: [...BAD, G], member: [...BAD, M], album: [...BAD, A] });
    expect([p.groupIds, p.memberIds, p.albumIds]).toEqual([[G], [M], [A]]);
  });

  it("у запит не потрапляє нічого, окрім uuid (in і or)", async () => {
    const p = parseCollectionParams({ group: [...BAD, G, G2], member: [...BAD, M], album: [...BAD, A] });
    let seen: URL | null = null;
    const client = new PostgrestClient("http://pg.test", {
      fetch: (async (input: RequestInfo | URL) => {
        seen = new URL(typeof input === "string" ? input : input.toString());
        return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
      }) as typeof fetch,
    });
    let qb = client.from("collection_cards").select("id").eq("owner_id", "00000000-0000-4000-8000-000000000000");
    // M належить G, A належить G2: обидва уточнення дають or=
    const ops = scopeFilters(
      p,
      new Map([[M, G]]),
      new Map([[A, G2]]),
    );
    for (const op of ops) qb = op.op === "in" ? qb.in(op.column, op.values) : op.op === "ov" ? qb.overlaps(op.column, op.values) : qb.or(op.expr);
    await qb;
    const url = seen!;
    expect([...new Set(url.searchParams.keys())].sort()).toEqual(["group_id", "or", "owner_id", "select"]);
    expect(url.searchParams.get("group_id")).toBe(`in.(${G},${G2})`);
    expect(url.searchParams.getAll("or")).toEqual([
      `(member_ids.ov."{${M}}",group_id.in.(${G2}))`,
      `(album_id.in.(${A}),group_id.in.(${G}))`,
    ]);
  });
});
