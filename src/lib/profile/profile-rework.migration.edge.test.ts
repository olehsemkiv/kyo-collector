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

describe("міграція profile_rework: додатково", () => {
  it("в одній транзакції: begin ... commit, notify після commit", () => {
    const b = code.search(/^begin;/im);
    const c = code.search(/^commit;/im);
    const n = code.search(/notify pgrst/i);
    expect(b).toBeGreaterThanOrEqual(0);
    expect(c).toBeGreaterThan(b);
    expect(n).toBeGreaterThan(c);
  });

  it("функція ліміту створюється ПЕРЕД прибиранням зайвих зірочок", () => {
    const fn = code.search(/create or replace function public\.collection_items_featured_guard/i);
    const cleanup = code.search(/row_number\(\)/i);
    expect(fn).toBeGreaterThanOrEqual(0);
    expect(cleanup).toBeGreaterThan(fn);
  });

  it("revoke all стоїть перед grant", () => {
    expect(code.search(/revoke all on public\.profiles/i)).toBeLessThan(
      code.search(/grant select on public\.profiles/i),
    );
    expect(code.search(/grant select on public\.profiles/i)).toBeLessThan(
      code.search(/grant update \(/i),
    );
  });

  it("не видає прав anon і не дає TRUNCATE/REFERENCES/TRIGGER на profiles", () => {
    expect(code).not.toMatch(/grant[^;]*\bto\b[^;]*\banon\b/i);
    expect(code).not.toMatch(/grant[^;]*(truncate|references|trigger)[^;]*on public\.profiles/i);
    expect(code).not.toMatch(/grant select on public\.profiles to anon/i);
  });

  it("grant update — колонковий (немає id/created_at), рівно 5 колонок", () => {
    const m = code.match(/grant update \(([^)]*)\)/i)!;
    const cols = m[1].split(",").map((s) => s.trim());
    expect(cols).toHaveLength(5);
    expect(cols).not.toContain("id");
    expect(cols).not.toContain("created_at");
  });

  it("жодного вимкнення RLS і жодного drop policy/trigger", () => {
    expect(code).not.toMatch(/disable row level security/i);
    expect(code).not.toMatch(/drop policy/i);
    expect(code).not.toMatch(/drop trigger/i);
  });

  it("ліміт 4 у перевірці рахує інші картки (card_id <> new.card_id), >= 4 один раз", () => {
    expect(code).toMatch(/ci\.card_id <> new\.card_id\) >= 4/);
    expect(code.match(/>= 4/g)).toHaveLength(1);
  });

  it("прибирання оновлює лише рядки з rn > 4 і лише featured_at", () => {
    expect(code).toMatch(/update public\.collection_items ci\s+set featured_at = null/i);
    expect(code).not.toMatch(/delete from public\.collection_items/i);
    expect(code).toMatch(/where featured_at is not null/i);
  });

  it("індекси часткові й ідемпотентні для обох FK", () => {
    expect(code).toMatch(/create index if not exists profiles_favorite_member_idx[^;]*where favorite_member_id is not null/i);
    expect(code).toMatch(/create index if not exists profiles_favorite_album_idx[^;]*where favorite_album_id is not null/i);
  });

  it("жодного cascade на FK улюблених", () => {
    expect(code).not.toMatch(/on delete cascade/i);
  });
});
