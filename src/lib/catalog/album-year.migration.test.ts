import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Без SQL-коментарів, щоб текст у коментарях не давав хибних збігів.
function load(file: string): string {
  return readFileSync(join(process.cwd(), "supabase/migrations", file), "utf8")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n");
}

const m1 = load("20261214000000_album_year_from_date.sql");
const m2 = load("20261215000000_album_year_grants_cleanup.sql");

describe("міграція 1: рік альбому з дати (статично)", () => {
  it("ідемпотентна", () => {
    expect(m1).toMatch(/create or replace function public\.albums_year_from_date/i);
    expect(m1).toMatch(/drop trigger if exists albums_year_from_date_biu/i);
    expect(m1).toMatch(/drop constraint if exists albums_release_date_check/i);
    expect(m1).toMatch(/drop constraint if exists albums_year_from_date_check/i);
  });

  it("нічого не дропає", () => {
    expect(m1).not.toMatch(/drop\s+(column|table|view)/i);
    expect(m1).not.toMatch(/alter table[^;]*drop column/i);
  });

  it("функція: search_path порожній, execute відкликано", () => {
    expect(m1).toMatch(/language plpgsql set search_path = ''/i);
    expect(m1).toMatch(
      /revoke execute on function public\.albums_year_from_date\(\) from public, anon, authenticated/i,
    );
  });

  it("тригер before insert or update of year, release_date", () => {
    expect(m1).toMatch(
      /create trigger albums_year_from_date_biu before insert or update of year, release_date on public\.albums/i,
    );
  });

  it("перевірка конфлікту стоїть перед update даних", () => {
    const conflict = m1.indexOf("raise exception 'kyo:album_year_conflict");
    const update = m1.search(/update public\.albums/i);
    expect(conflict).toBeGreaterThan(-1);
    expect(update).toBeGreaterThan(conflict);
  });

  it("check-інваріант", () => {
    expect(m1).toMatch(
      /add constraint albums_year_from_date_check\s+check \(year is not distinct from extract\(year from release_date\)::smallint\)/i,
    );
  });

  it("права: revoke all, без truncate, year у grant insert/update", () => {
    expect(m1).toMatch(/revoke all on public\.albums from anon, authenticated/i);
    expect(m1).not.toMatch(/truncate/i);
    expect(m1).toMatch(/grant insert \([^)]*\byear\b[^)]*\) on public\.albums to authenticated/i);
    expect(m1).toMatch(/grant update \([^)]*\byear\b[^)]*\) on public\.albums to authenticated/i);
  });
});

describe("міграція 2: прибирання прав", () => {
  it("revoke all і grant insert/update без year", () => {
    expect(m2).toMatch(/revoke all on public\.albums from anon, authenticated/i);
    expect(m2).toMatch(/grant select, delete on public\.albums to authenticated/i);
    expect(m2).toMatch(/grant insert \(group_id, title, release_date\) on public\.albums/i);
    expect(m2).toMatch(/grant update \(title, release_date, cover_path\) on public\.albums/i);
    expect(m2).not.toMatch(/\byear\b/i);
    expect(m2).not.toMatch(/truncate/i);
  });
});

describe("клієнт не пише year в albums", () => {
  it("actions.ts не згадує year", () => {
    const src = readFileSync(
      join(process.cwd(), "src/app/(app)/add/catalog/actions.ts"),
      "utf8",
    );
    expect(src).not.toMatch(/\byear\b/);
  });
  it("форми не мають поля «Рік» і syncYearFromDate", () => {
    for (const f of ["item-edit-dialog.tsx", "create-form.tsx"]) {
      const src = readFileSync(join(process.cwd(), "src/app/(app)/add/catalog", f), "utf8");
      expect(src).not.toContain('name="year"');
      expect(src).not.toContain("syncYearFromDate");
    }
  });
  it("seed-скрипти не вставляють albums з year", () => {
    const dir = join(process.cwd(), "supabase/dev");
    for (const f of readdirSync(dir).filter((x) => x.startsWith("seed_"))) {
      const sql = readFileSync(join(dir, f), "utf8");
      expect(sql, f).not.toMatch(/insert into public\.albums \([^)]*\byear\b/i);
    }
  });
});
