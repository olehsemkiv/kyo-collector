import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  join(process.cwd(), "supabase/migrations/20261213000000_templates.sql"),
  "utf8",
);
const code = sql
  .replace(/\r\n/g, "\n")
  .split("\n")
  .filter((l) => !l.trim().startsWith("--"))
  .join("\n");

const TABLES = ["templates", "template_sections", "template_cards", "template_saves"];
const FUNCS = [
  "save_template\\(uuid, text, text, jsonb\\)",
  "template_list\\(uuid, text, uuid\\)",
  "template_items\\(uuid, uuid\\)",
];

describe("міграція templates (статично)", () => {
  it("RLS увімкнено на всіх 4 таблицях", () => {
    for (const t of TABLES) {
      expect(code).toMatch(new RegExp(`alter table public\\.${t}\\s+enable row level security`, "i"));
    }
  });

  it("кожна таблиця створюється if not exists", () => {
    for (const t of TABLES) {
      expect(code).toMatch(new RegExp(`create table if not exists public\\.${t}\\b`, "i"));
    }
  });

  it("revoke all від anon, authenticated для всіх таблиць", () => {
    const m = code.match(/revoke all on ([^;]+?)\s+from anon, authenticated;/i);
    expect(m).not.toBeNull();
    for (const t of TABLES) expect(m![1]).toContain(`public.${t}`);
  });

  it("немає table-wide grant insert/update/all/truncate", () => {
    expect(code).not.toMatch(/grant\s+(insert|update|all|truncate|references|trigger)\s+on\b/i);
    expect(code).not.toMatch(/grant[^;]*\btruncate\b/i);
  });

  it("insert/update лише по колонках; created_by/user_id не видаються", () => {
    const colGrants = [...code.matchAll(/grant (insert|update) \(([^)]*)\) on public\.(\w+)/gi)];
    expect(colGrants.length).toBeGreaterThan(0);
    for (const [, , cols] of colGrants) {
      expect(cols).not.toMatch(/created_by|user_id|\bid\b/);
    }
    expect(code).not.toMatch(/grant update[^;]*on public\.(template_sections|template_cards|template_saves)/i);
  });

  it("політики лише to authenticated, без anon/public", () => {
    const pols = [...code.matchAll(/create policy [\s\S]*?;/gi)].map((m) => m[0]);
    expect(pols.length).toBeGreaterThanOrEqual(12);
    for (const p of pols) expect(p).toMatch(/to authenticated/i);
  });

  it("політики: змінює лише автор, saves лише свої і не на власний темплейт", () => {
    expect(code).toMatch(/templates_update_own[\s\S]*?created_by = \(select auth\.uid\(\)\)/);
    expect(code).toMatch(/template_saves_insert_own[\s\S]*?t\.created_by <> \(select auth\.uid\(\)\)/);
    expect(code).toMatch(/template_saves_delete_own[\s\S]*?user_id = \(select auth\.uid\(\)\)/);
    expect(code).not.toMatch(/create policy "template_saves_update/i);
  });

  it("функції: security invoker, порожній search_path", () => {
    const fns = [...code.matchAll(/create or replace function public\.\w+[\s\S]*?(?:as \$\$|\$\$;?)/gi)];
    expect(fns).toHaveLength(3);
    for (const [f] of fns) {
      expect(f).toMatch(/security invoker/i);
      expect(f).not.toMatch(/security definer/i);
      expect(f).toMatch(/set search_path = ''/i);
    }
  });

  it("execute: revoke від public, anon і grant лише authenticated", () => {
    for (const f of FUNCS) {
      expect(code).toMatch(new RegExp(`revoke execute on function public\\.${f} from public, anon;`, "i"));
      expect(code).toMatch(new RegExp(`grant execute on function public\\.${f} to authenticated;`, "i"));
    }
    expect(code).not.toMatch(/grant execute[^;]*to (anon|public)/i);
  });

  it("ідемпотентна, без drop table/column", () => {
    expect(code).toMatch(/create index if not exists/i);
    expect(code).toMatch(/drop trigger if exists templates_set_updated_at/i);
    expect((code.match(/create policy/gi) ?? []).length).toBe((code.match(/drop policy if exists/gi) ?? []).length);
    expect(code).not.toMatch(/^\s*drop (table|column)/im);
    expect(code).toMatch(/notify pgrst, 'reload schema'/i);
  });

  it("повідомлення помилок save_template узгоджені з кодом, template_list перевіряє scope", () => {
    expect(code).toContain("kyo:template_bad_scope");
    expect(code).toContain("kyo:template_not_found");
    expect(code).toContain("kyo:template_bad_payload");
    expect(code).toContain("kyo:template_too_big");
  });

  it("save_template: ранні перевірки лімітів і форми payload до змін", () => {
    expect(code).toContain("jsonb_array_length(p_sections) > 50");
    expect(code).toContain("jsonb_array_length(v_sec -> 'card_ids') > 100");
    expect(code).toContain("jsonb_typeof(v_sec) is distinct from 'object'");
    expect(code.indexOf("jsonb_array_length(p_sections) > 50")).toBeLessThan(
      code.indexOf("insert into public.templates (title"),
    );
  });

  it("template_list має необов'язковий фільтр p_template_id", () => {
    expect(code).toMatch(/p_template_id uuid default null/);
    expect(code).toMatch(/p_template_id is null or t.id = p_template_id/);
  });
});
