import { PostgrestClient } from "@supabase/postgrest-js";
import { describe, expect, it } from "vitest";
import {
  buildCollectionHref,
  collectionGroupHref,
  hasActiveFilters,
  parseCollectionParams,
  sanitizeCollectionFilters,
  withoutGroups,
} from "./params";
import { scopeFilters } from "./query-helpers";

const IVE = "11111111-1111-4111-8111-111111111111";
const ITZY = "22222222-2222-4222-8222-222222222222";
const ALB = "66666666-6666-4666-8666-666666666666";
const base = { groupIds: [IVE], memberIds: [], albumIds: [], noAlbumGroupIds: [] as string[] };
const albumGroup = new Map([[ALB, IVE]]);

describe("«Інше» у фільтрі «Альбом»: URL", () => {
  it("парсить none:<gid>, нижній регістр, лише з вибраним гуртом", () => {
    const f = parseCollectionParams({ group: IVE, album: [`none:${IVE.toUpperCase()}`, ALB] });
    expect(f.noAlbumGroupIds).toEqual([IVE]);
    expect(f.albumIds).toEqual([ALB]);
    expect(parseCollectionParams({ album: `none:${IVE}` }).noAlbumGroupIds).toEqual([]);
    expect(parseCollectionParams({ group: IVE, album: `none:${ITZY}` }).noAlbumGroupIds).toEqual([]);
  });

  it("ігнорує none:<не uuid> і дублікати", () => {
    const f = parseCollectionParams({ group: IVE, album: ["none:x", "none:", "none", `none:${IVE}`, `none:${IVE}`] });
    expect(f.noAlbumGroupIds).toEqual([IVE]);
    expect(f.albumIds).toEqual([]);
  });

  it("round-trip через buildCollectionHref", () => {
    const f = parseCollectionParams({ group: IVE, album: [`none:${IVE}`, ALB] });
    const href = buildCollectionHref("/cards", f);
    expect(href).toBe(`/cards?group=${IVE}&album=${ALB}&album=none%3A${IVE}`);
    const url = new URL(href, "http://x");
    expect(parseCollectionParams({ group: url.searchParams.getAll("group"), album: url.searchParams.getAll("album") })).toEqual(
      f,
    );
  });

  it("hasActiveFilters, sanitize і withoutGroups", () => {
    const f = parseCollectionParams({ group: [IVE, ITZY], album: [`none:${IVE}`, `none:${ITZY}`] });
    expect(hasActiveFilters(f)).toBe(true);
    const known = {
      groupIds: new Set([IVE]),
      members: [],
      albums: [],
      tagIds: new Set<string>(),
    };
    expect(sanitizeCollectionFilters(f, known).noAlbumGroupIds).toEqual([IVE]);
    const w = withoutGroups(f, [ITZY], { memberGroup: new Map(), albumGroup: new Map() });
    expect(w.noAlbumGroupIds).toEqual([IVE]);
    expect(withoutGroups(f, [IVE, ITZY], { memberGroup: new Map(), albumGroup: new Map() }).noAlbumGroupIds).toEqual([]);
  });

  it("collectionGroupHref з albumId none", () => {
    expect(collectionGroupHref("/cards", IVE, { albumId: "none" })).toBe(`/cards?group=${IVE}&album=none%3A${IVE}`);
  });
});

describe("«Інше»: scopeFilters", () => {
  it("лише «Інше» в єдиному гурті -> or з and(group, is.null)", () => {
    expect(scopeFilters({ ...base, noAlbumGroupIds: [IVE] }, new Map(), albumGroup)).toEqual([
      { op: "in", column: "group_id", values: [IVE] },
      { op: "or", expr: `and(group_id.in.(${IVE}),album_id.is.null)` },
    ]);
  });

  it("«Інше» + альбом", () => {
    const ops = scopeFilters({ ...base, albumIds: [ALB], noAlbumGroupIds: [IVE] }, new Map(), albumGroup);
    expect(ops[1]).toEqual({ op: "or", expr: `album_id.in.(${ALB}),and(group_id.in.(${IVE}),album_id.is.null)` });
  });

  it("«Інше» в одному з двох гуртів: інший не звужується", () => {
    const ops = scopeFilters({ ...base, groupIds: [IVE, ITZY], noAlbumGroupIds: [IVE] }, new Map(), albumGroup);
    expect(ops[1]).toEqual({ op: "or", expr: `and(group_id.in.(${IVE}),album_id.is.null),group_id.in.(${ITZY})` });
  });

  it("«Інше» гурту, якого немає серед вибраних, ігнорується; не-uuid не потрапляє у вираз", () => {
    expect(scopeFilters({ ...base, noAlbumGroupIds: [ITZY] }, new Map(), albumGroup)).toEqual([
      { op: "in", column: "group_id", values: [IVE] },
    ]);
    const ops = scopeFilters({ ...base, noAlbumGroupIds: [`${IVE}),group_id.in.(x`] }, new Map(), albumGroup);
    expect(ops).toEqual([{ op: "in", column: "group_id", values: [IVE] }]);
  });

  it("PostgREST приймає вкладений and() у or=", async () => {
    let seen: URL | null = null;
    const client = new PostgrestClient("http://pg.test", {
      fetch: (async (input: RequestInfo | URL) => {
        seen = new URL(typeof input === "string" ? input : input.toString());
        return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
      }) as typeof fetch,
    });
    let q = client.from("catalog_cards").select("id");
    for (const op of scopeFilters({ ...base, groupIds: [IVE, ITZY], noAlbumGroupIds: [IVE] }, new Map(), albumGroup)) {
      q = op.op === "in" ? q.in(op.column, op.values) : op.op === "ov" ? q.overlaps(op.column, op.values) : q.or(op.expr);
    }
    await q;
    expect(seen!.searchParams.get("or")).toBe(
      `(and(group_id.in.(${IVE}),album_id.is.null),group_id.in.(${ITZY}))`,
    );
  });
});
