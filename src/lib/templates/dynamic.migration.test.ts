import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { TEMPLATE_RULE_LIMITS } from "./rule";

const sql = readFileSync(join(process.cwd(), "supabase/migrations/20261222000000_dynamic_templates.sql"), "utf8");
const code = sql
  .split(/\r?\n/)
  .filter((l) => !l.trim().startsWith("--"))
  .join("\n");
const lower = code.toLowerCase();

/** Тіла `create [or replace] function public.<name>` до наступного `create`/кінця. */
function functionBlock(name: string): string {
  const re = new RegExp(`create (?:or replace )?function public\\.${name}\\(`, "i");
  const m = re.exec(code);
  expect(m, `функція ${name}`).not.toBeNull();
  const start = m!.index;
  const rest = code.slice(start + 1);
  const next = rest.search(/\ncreate (?:or replace )?function |\ndrop |\ncreate trigger |\nnotify /i);
  return code.slice(start, next === -1 ? undefined : start + 1 + next);
}

const FUNCS = [
  "templates_rule_refs",
  "templates_kind_guard",
  "template_sections_kind_guard",
  "template_rule_match",
  "template_rule_items",
  "save_dynamic_template",
  "save_template",
  "freeze_template",
  "template_list",
];

describe("міграція dynamic_templates (статично)", () => {
  it("ліміти check-обмежень дорівнюють TEMPLATE_RULE_LIMITS", () => {
    const L = TEMPLATE_RULE_LIMITS;
    expect(code).toContain(`cardinality(rule_member_ids) <= ${L.members}`);
    expect(code).toContain(`cardinality(rule_album_ids) <= ${L.albums}`);
    expect(code).toContain(`cardinality(rule_exclude_album_ids) <= ${L.albums}`);
    expect(code).toContain(`cardinality(rule_tag_ids) <= ${L.tags}`);
    expect(code).toContain(`cardinality(rule_exclude_tag_ids) <= ${L.tags}`);
    // ліміт карток: save_dynamic_template відхиляє понад 1000, template_rule_items обрізає до 1000
    expect(code).toContain(`v_n > ${L.cardsTotal}`);
    expect(code).toContain(`least(greatest(coalesce(p_limit, ${L.cardsTotal}), 1), ${L.cardsTotal})`);
  });

  it("кожна функція: security invoker і set search_path = ''", () => {
    for (const f of FUNCS) {
      const b = functionBlock(f).toLowerCase();
      expect(b, f).toContain("security invoker");
      expect(b, f).toContain("set search_path = ''");
    }
  });

  it("публічні функції: revoke execute від public, anon і grant authenticated", () => {
    const pub = [
      "template_rule_match\\(uuid, uuid\\[\\], uuid\\[\\], boolean, uuid\\[\\], boolean, uuid\\[\\], uuid\\[\\]\\)",
      "template_rule_items\\(uuid, uuid, uuid\\[\\], uuid\\[\\], boolean, uuid\\[\\], boolean, uuid\\[\\], uuid\\[\\], int\\)",
      "save_dynamic_template\\(uuid, text, text, uuid, uuid\\[\\], uuid\\[\\], boolean, uuid\\[\\], boolean, uuid\\[\\], uuid\\[\\]\\)",
      "freeze_template\\(uuid, jsonb\\)",
      "save_template\\(uuid, text, text, jsonb\\)",
      "template_list\\(uuid, text, uuid\\)",
    ];
    for (const sig of pub) {
      expect(lower, sig).toMatch(new RegExp(`revoke execute on function public\\.${sig}\\s+from public, anon;`, "i"));
      expect(lower, sig).toMatch(new RegExp(`grant execute on function public\\.${sig}\\s+to authenticated;`, "i"));
    }
  });

  it("тригерні функції закриті від усіх ролей", () => {
    for (const f of ["templates_rule_refs", "templates_kind_guard", "template_sections_kind_guard"]) {
      expect(lower).toContain(`revoke execute on function public.${f}() from public, anon, authenticated;`);
    }
  });

  it("посилання правила без FK (свідомо м'які)", () => {
    expect(lower).not.toMatch(/references\s+public\.(members|albums|tags|groups)/);
    expect(lower).not.toMatch(/foreign key/);
  });

  it("NULL-безпечне виключення альбомів", () => {
    expect(code).toContain("c.album_id is null or not (c.album_id = any(coalesce(p_exclude_album_ids");
    expect(code).toContain("not (coalesce(p_exclude_album_none, false) and c.album_id is null)");
  });

  it("template_list: drop перед create (змінюється returns table), нові колонки в кінці", () => {
    const drop = lower.indexOf("drop function if exists public.template_list(uuid, text, uuid);");
    const create = lower.indexOf("create function public.template_list(");
    expect(drop).toBeGreaterThan(-1);
    expect(create).toBeGreaterThan(drop);
    expect(lower).toContain("viewer_saved boolean,\n  kind text, rule_group_id uuid, rule_group_name text, rule_missing boolean");
  });

  it("колонки й обмеження ідемпотентні, права на нові колонки додаються без revoke all на таблицю", () => {
    expect(lower).toContain("add column if not exists kind text not null default 'manual'");
    for (const c of ["templates_kind_check", "templates_rule_shape_check", "templates_rule_albums_check", "templates_rule_tags_check", "templates_rule_sizes_check", "templates_rule_nulls_check"]) {
      expect(lower).toContain(`drop constraint if exists ${c}`);
      expect(lower).toContain(`add constraint ${c}`);
    }
    expect(lower).toMatch(/grant insert \(kind, rule_group_id[^)]*rule_exclude_tag_ids\)\s+on public\.templates to authenticated/);
    expect(lower).toMatch(/grant update \(kind, rule_group_id[^)]*rule_exclude_tag_ids\)\s+on public\.templates to authenticated/);
    expect(lower).not.toMatch(/revoke all on public\.templates/);
    expect(lower).not.toMatch(/create table|truncate/);
  });

  it("тригери: ідемпотентні й на потрібних таблицях", () => {
    expect(lower).toContain("drop trigger if exists templates_rule_refs_biu on public.templates;");
    expect(lower).toContain("drop trigger if exists templates_kind_guard_bu on public.templates;");
    expect(lower).toContain("drop trigger if exists template_sections_kind_guard_bi on public.template_sections;");
    expect(lower).toContain("before update of kind on public.templates");
    expect(lower).toContain("before insert on public.template_sections");
  });

  it("коди помилок міграції відомі errors.ts", () => {
    const errors = readFileSync(join(process.cwd(), "src/lib/templates/errors.ts"), "utf8");
    const codes = new Set([...code.matchAll(/kyo:[a-z_]+/g)].map((m) => m[0]));
    expect(codes.size).toBeGreaterThan(0);
    for (const c of codes) {
      if (c === "kyo:template_bad_scope") continue; // внутрішній (scope задає код)
      expect(errors, c).toContain(c);
    }
  });

  it("міграція завершується reload schema", () => {
    expect(lower).toContain("notify pgrst, 'reload schema';");
  });
});
