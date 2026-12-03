import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  join(process.cwd(), "supabase/migrations/20261212000000_showcase.sql"),
  "utf8",
);
// Без SQL-коментарів, щоб відкат у коментарях не давав хибних збігів.
const code = sql
  .replace(/\r\n/g, "\n")
  .split("\n")
  .filter((l) => !l.trim().startsWith("--"))
  .join("\n");

describe("міграція showcase (статично)", () => {
  it("ідемпотентна", () => {
    expect(code).toMatch(/add column if not exists featured_at/i);
    expect(code).toMatch(/create index if not exists/i);
    expect(code).toMatch(/create or replace function public\.collection_items_featured_guard/i);
    expect(code).toMatch(/drop trigger if exists collection_items_featured_bu/i);
    expect(code).toMatch(/create or replace view public\.collection_cards/i);
    expect(code).not.toMatch(/^\s*drop (table|column)/im);
  });

  it("функція тригера: search_path порожній, execute відкликано", () => {
    expect(code).toMatch(/language plpgsql set search_path = ''/i);
    expect(code).toMatch(
      /revoke execute on function public\.collection_items_featured_guard\(\) from public, anon, authenticated/i,
    );
  });

  it("тіло тригера кваліфікує таблиці схемою public", () => {
    const body = code.slice(code.indexOf("begin"), code.indexOf("end $$"));
    expect(body).not.toMatch(/\bfrom\s+collection_items\b/i);
    expect(body).toMatch(/from public\.collection_items/i);
  });

  it("view: security_invoker, revoke/grant лише select для authenticated", () => {
    expect(code).toMatch(/with \(security_invoker = true\)/i);
    expect(code).toMatch(/revoke all on public\.collection_cards from public, anon, authenticated/i);
    expect(code).toMatch(/grant select on public\.collection_cards to authenticated/i);
    expect(code).not.toMatch(/grant (insert|update|delete|all)[^;]*on public\.collection_cards/i);
  });

  it("view: featured_at останньою колонкою (сумісність create or replace)", () => {
    const start = code.indexOf("select\n  c.id");
    const sel = code.slice(start, code.indexOf("\nfrom public.collection_items ci", start));
    const cols = sel.trim().split("\n").map((l) => l.trim()).filter(Boolean);
    expect(cols[cols.length - 1]).toBe("ci.featured_at");
  });

  it("права: лише update(featured_at), без insert і без table-wide grant", () => {
    expect(code).toMatch(/grant update \(featured_at\) on public\.collection_items to authenticated/i);
    expect(code).not.toMatch(/grant insert[^;]*featured_at/i);
    expect(code).not.toMatch(/grant (all|update|insert)\s+on public\.collection_items/i);
  });

  it("тригер: before update of status, featured_at; повідомлення збігаються з клієнтом", () => {
    expect(code).toMatch(/before update of status, featured_at on public\.collection_items/i);
    expect(code).toContain("kyo:featured_limit");
    expect(code).toContain("kyo:featured_not_have");
    expect(code).toMatch(/errcode = '23514'/);
  });

  it("містить notify pgrst", () => {
    expect(code).toMatch(/notify pgrst, 'reload schema'/i);
  });
});
