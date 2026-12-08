import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function read(rel: string, stripComments = true): string {
  const sql = readFileSync(join(process.cwd(), rel), "utf8").replace(/\r\n/g, "\n");
  return stripComments
    ? sql
        .split("\n")
        .filter((l) => !l.trim().startsWith("--"))
        .join("\n")
    : sql;
}

const code = read("supabase/migrations/20261217000000_unit_cards.sql");
const report = read("supabase/dev/20_report.sql");

describe("міграція unit_cards: доповнення (політики, токени, порядок, view)", () => {
  it("три політики card_members, без update-політики; insert/delete лише для автора картки", () => {
    for (const p of ["card_members_select_allowed", "card_members_insert_own", "card_members_delete_own"]) {
      expect(code).toContain(`create policy "${p}" on public.card_members`);
    }
    expect(code).not.toMatch(/create policy "[^"]*" on public\.card_members\s+for update/i);
    const ins = code.slice(code.indexOf('create policy "card_members_insert_own"'), code.indexOf('drop policy if exists "card_members_delete_own"'));
    expect(ins).toMatch(/owner_id\s*=\s*\(?\s*select auth\.uid\(\)|owner_id\s*=\s*auth\.uid\(\)/);
    expect(ins).toContain("is_allowed()");
  });

  it("анон не отримує жодних grant на card_members", () => {
    expect(code).not.toMatch(/grant [^;]*on public\.card_members to[^;]*\banon\b/i);
    expect(code).not.toMatch(/grant (all|truncate|update)\b[^;]*on public\.card_members/i);
  });

  it("усі чотири kyo:unit_* токени з errcode 23514", () => {
    for (const t of ["unit_solo", "unit_with_member", "unit_too_few", "unit_too_many"]) {
      expect(code).toMatch(new RegExp(`raise exception 'kyo:${t}' using errcode = '23514'`));
    }
  });

  it("RPC update: спершу delete card_members, потім update cards", () => {
    const upd = code.slice(code.indexOf("function public.update_catalog_card"));
    expect(upd.indexOf("delete from public.card_members")).toBeGreaterThan(-1);
    expect(upd.indexOf("delete from public.card_members")).toBeLessThan(upd.indexOf("update public.cards"));
  });

  it("RPC не security definer (RLS діє)", () => {
    expect(code).not.toMatch(/security definer/i);
  });

  it("фасети учасниць: union (не union all) з card_members", () => {
    const f = code.slice(code.indexOf("create or replace view public.collection_facets"), code.indexOf("create or replace view public.catalog_facets"));
    expect(f).toContain("card_members");
    expect(f).toMatch(/\bunion\b(?!\s+all)/i);
  });
});

describe("dev/20_report.sql", () => {
  it("вмикає set constraints all immediate (інакше deferred-тригер не спрацює)", () => {
    expect(report).toMatch(/set constraints all immediate/);
  });
  it("містить перевірки t4..t7 для токенів інваріанту", () => {
    for (const t of ["unit_too_few", "unit_with_member", "unit_solo"]) expect(report).toContain(t);
  });
});
