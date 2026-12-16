import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  join(process.cwd(), "supabase/migrations/20261220000000_tag_length.sql"),
  "utf8",
);
const code = sql
  .split(/\r?\n/)
  .filter((l) => !l.trim().startsWith("--"))
  .join("\n")
  .toLowerCase();

describe("міграція tag_length", () => {
  it("шукає старі check-и через pg_constraint і знімає їх", () => {
    expect(code).toContain("pg_constraint");
    expect(code).toContain("char_length(name)");
    expect(code).toContain("drop constraint %i");
  });

  it("ідемпотентно перестворює tags_name_check з лімітом 60", () => {
    expect(code).toContain("drop constraint if exists tags_name_check");
    expect(code).toMatch(
      /add constraint tags_name_check\s+check \(name = btrim\(name\) and char_length\(name\) between 1 and 60\)/,
    );
  });

  it("не чіпає права й не створює таблиць", () => {
    expect(code).not.toMatch(/\b(grant|revoke|truncate)\b/);
    expect(code).not.toContain("create table");
  });

  it("безпечна для вставки через шаблонний рядок", () => {
    expect(sql).not.toContain("`");
    expect(sql).not.toContain("${");
  });
});
