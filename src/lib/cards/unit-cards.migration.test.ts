import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function load(name: string): string {
  const sql = readFileSync(join(process.cwd(), "supabase/migrations", name), "utf8");
  return sql
    .replace(/\r\n/g, "\n")
    .split("\n")
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n");
}

const code = load("20261217000000_unit_cards.sql");
const cleanup = load("20261218000000_unit_cards_cleanup.sql");

describe("міграція unit_cards (статично)", () => {
  it("таблиця, RLS і права: revoke all, мінімальні grant, без update", () => {
    expect(code).toMatch(/create table if not exists public\.card_members/i);
    expect(code).toMatch(/alter table public\.card_members enable row level security/i);
    expect(code).toMatch(/revoke all on public\.card_members from anon, authenticated/i);
    expect(code).toMatch(/grant select, delete on public\.card_members to authenticated/i);
    expect(code).toMatch(/grant insert \(card_id, member_id\) on public\.card_members to authenticated/i);
    expect(code).not.toMatch(/grant[^;]*\bupdate\b[^;]*card_members/i);
    expect(code).not.toMatch(/create policy[^;]*for update/i);
  });

  it("складені FK й унікальність cards (id, group_id) у do-блоці", () => {
    expect(code).toMatch(/do \$\$[\s\S]*cards_id_group_key[\s\S]*unique \(id, group_id\)[\s\S]*end \$\$/i);
    expect(code).toMatch(
      /card_members_card_fkey\s+foreign key \(card_id, group_id\) references public\.cards \(id, group_id\)\s+on delete cascade on update cascade/i,
    );
    expect(code).toMatch(
      /card_members_member_fkey\s+foreign key \(member_id, group_id\) references public\.members \(id, group_id\)\s+on delete restrict/i,
    );
  });

  it("deferred constraint triggers і функції з search_path = '' та revoke execute", () => {
    expect(code.match(/create constraint trigger/gi)).toHaveLength(2);
    expect(code.match(/deferrable initially deferred/gi)).toHaveLength(2);
    for (const fn of ["card_units_check", "card_members_fill_group"]) {
      expect(code).toMatch(new RegExp(`create or replace function public\\.${fn}\\(\\)[\\s\\S]*?set search_path = ''`, "i"));
      expect(code).toMatch(new RegExp(`revoke execute on function public\\.${fn}\\(\\) from public, anon, authenticated`, "i"));
    }
    for (const k of ["unit_solo", "unit_with_member", "unit_too_few", "unit_too_many"]) {
      expect(code).toContain(`kyo:${k}`);
    }
  });

  it("нові сигнатури RPC з p_member_ids і правами", () => {
    expect(code).toMatch(/revoke execute on function public\.create_catalog_card\(uuid, uuid, uuid, text, text, uuid\[\], text, smallint, text, uuid\[\]\)\s+from public, anon/i);
    expect(code).toMatch(/grant execute on function public\.create_catalog_card\(uuid, uuid, uuid, text, text, uuid\[\], text, smallint, text, uuid\[\]\)\s+to authenticated/i);
    expect(code).toMatch(/revoke execute on function public\.update_catalog_card\(uuid, uuid, uuid, uuid, text, text, uuid\[\], uuid\[\]\)\s+from public, anon/i);
    expect(code).toMatch(/grant execute on function public\.update_catalog_card\(uuid, uuid, uuid, uuid, text, text, uuid\[\], uuid\[\]\)\s+to authenticated/i);
    // update: рядки card_members видаляються ДО зміни cards
    const upd = code.slice(code.indexOf("function public.update_catalog_card"));
    expect(upd.indexOf("delete from public.card_members")).toBeLessThan(upd.indexOf("update public.cards set"));
  });

  it("view: security_invoker, revoke/grant, нові колонки після holders / featured_at", () => {
    for (const v of ["catalog_cards", "collection_cards", "collection_member_stats", "collection_facets", "catalog_facets"]) {
      expect(code).toMatch(new RegExp(`create or replace view public\\.${v}\\s+with \\(security_invoker = true\\)`, "i"));
      expect(code).toMatch(new RegExp(`revoke all on public\\.${v}\\s+from public, anon, authenticated`, "i"));
      expect(code).toMatch(new RegExp(`grant select on public\\.${v}\\s+to authenticated`, "i"));
    }
    expect(code).toMatch(/as holders,\s*cmem\.ids as member_ids,\s*cmem\.members as members,\s*cmem\.names collate "uk-x-icu" as member_names/i);
    expect(code).toMatch(/ci\.featured_at,\s*cmem\.ids as member_ids/i);
    expect(code).not.toMatch(/create or replace view public\.(collection_album_stats|profile_card_counts)/i);
  });

  it("template_items: drop перед create і повторний grant", () => {
    const iDrop = code.search(/drop function if exists public\.template_items\(uuid, uuid\)/i);
    const iCreate = code.search(/create function public\.template_items/i);
    expect(iDrop).toBeGreaterThan(-1);
    expect(iCreate).toBeGreaterThan(iDrop);
    expect(code).toMatch(/member_ids uuid\[\], member_names text/i);
    expect(code).toMatch(/grant execute on function public\.template_items\(uuid, uuid\) to authenticated/i);
  });

  it("без drop table / drop column, є notify pgrst", () => {
    expect(code).not.toMatch(/^\s*drop (table|column)/im);
    expect(code).not.toMatch(/alter table[^;]*drop column/i);
    expect(code).toMatch(/notify pgrst, 'reload schema'/i);
  });

  it("cleanup: лише drop function if exists двох старих сигнатур", () => {
    const stmts = cleanup.split(";").map((s) => s.trim()).filter(Boolean);
    expect(stmts).toHaveLength(3);
    expect(stmts[0]).toMatch(/^drop function if exists public\.create_catalog_card\(uuid, uuid, uuid, text, text, uuid\[\], text, smallint, text\)$/i);
    expect(stmts[1]).toMatch(/^drop function if exists public\.update_catalog_card\(uuid, uuid, uuid, uuid, text, text, uuid\[\]\)$/i);
    expect(stmts[2]).toMatch(/^notify pgrst/i);
  });
});
