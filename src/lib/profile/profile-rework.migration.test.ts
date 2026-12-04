import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  join(process.cwd(), "supabase/migrations/20261216000000_profile_rework.sql"),
  "utf8",
);
const code = sql
  .replace(/\r\n/g, "\n")
  .split("\n")
  .filter((l) => !l.trim().startsWith("--"))
  .join("\n");

describe("міграція profile_rework (статично)", () => {
  it("колонки й FK з on delete set null, ідемпотентно", () => {
    expect(code).toMatch(/add column if not exists favorite_member_id/i);
    expect(code).toMatch(/add column if not exists favorite_album_id/i);
    expect(code).toMatch(/drop constraint if exists profiles_favorite_member_fkey/i);
    expect(code).toMatch(/drop constraint if exists profiles_favorite_album_fkey/i);
    expect(code).toMatch(
      /constraint profiles_favorite_member_fkey\s+foreign key \(favorite_member_id\) references public\.members\(id\) on delete set null/i,
    );
    expect(code).toMatch(
      /constraint profiles_favorite_album_fkey\s+foreign key \(favorite_album_id\) references public\.albums\(id\) on delete set null/i,
    );
    expect(code).not.toMatch(/^\s*drop (table|column)/im);
  });

  it("права: revoke all, update лише потрібних колонок, без insert/delete", () => {
    expect(code).toMatch(/revoke all on public\.profiles from anon, authenticated/i);
    const grant = code.match(/grant update \(([^)]*)\)\s+on public\.profiles to authenticated/i);
    expect(grant).toBeTruthy();
    expect(grant![1].split(",").map((c) => c.trim())).toEqual([
      "username",
      "display_name",
      "avatar_url",
      "favorite_member_id",
      "favorite_album_id",
    ]);
    expect(code).not.toMatch(/grant (insert|delete|all)[^;]*on public\.profiles/i);
  });

  it("тригер вітрини: ліміт 4, search_path порожній, execute відкликано", () => {
    expect(code).toMatch(/create or replace function public\.collection_items_featured_guard/i);
    expect(code).toMatch(/language plpgsql set search_path = ''/i);
    expect(code).toContain(">= 4");
    expect(code).not.toContain(">= 12");
    expect(code).toContain("kyo:featured_limit");
    expect(code).toMatch(
      /revoke execute on function public\.collection_items_featured_guard\(\) from public, anon, authenticated/i,
    );
  });

  it("прибирання зайвих зірочок: 4 найновіші лишаються", () => {
    expect(code).toMatch(
      /row_number\(\) over \(partition by user_id order by featured_at desc, card_id desc\)/i,
    );
    expect(code).toMatch(/r\.rn > 4/);
  });

  it("notify pgrst", () => {
    expect(code).toMatch(/notify pgrst, 'reload schema'/i);
  });
});
