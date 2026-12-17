import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const raw = readFileSync(join(process.cwd(), "supabase/migrations/20261222000000_dynamic_templates.sql"), "utf8");
// без повних і кінцевих коментарів (`-- ...`), щоб слова в коментарях не давали хибних збігів
const code = raw
  .split(/\r?\n/)
  .map((l) => l.replace(/--.*$/, ""))
  .filter((l) => l.trim() !== "")
  .join("\n");
const lower = code.toLowerCase();

function block(name: string): string {
  const re = new RegExp(`create (?:or replace )?function public\\.${name}\\(`, "i");
  const m = re.exec(code);
  expect(m, `функція ${name}`).not.toBeNull();
  const rest = code.slice(m!.index + 1);
  const next = rest.search(/\ncreate (?:or replace )?function |\ndrop |\ncreate trigger |\nnotify |\nrevoke /i);
  return code.slice(m!.index, next === -1 ? undefined : m!.index + 1 + next);
}

describe("міграція dynamic_templates: SQL-безпека", () => {
  it("ніде немає security definer", () => {
    expect(lower).not.toMatch(/security\s+definer/);
  });

  it("жодного grant до public / anon, жодного grant all", () => {
    expect(lower).not.toMatch(/grant\s+[^;]*\bto\s+(public|anon)\b/);
    expect(lower).not.toMatch(/grant\s+all/);
    expect(lower).not.toMatch(/grant\s+(truncate|references|trigger)/);
  });

  it("гранти на колонки лише insert/update, тільки authenticated, без delete/select-прав на таблицю", () => {
    const grants = [...lower.matchAll(/grant\s+(\w+)\s*(\([^)]*\))?\s*on\s+([\w.]+)\s+to\s+(\w+)/g)];
    const tableGrants = grants.filter((g) => g[3] === "public.templates");
    expect(tableGrants.length).toBe(2);
    for (const g of tableGrants) {
      expect(["insert", "update"]).toContain(g[1]);
      expect(g[2], "має бути колонковий грант").toBeTruthy();
      expect(g[4]).toBe("authenticated");
    }
  });

  it("колонковий грант не включає службові колонки (created_by, id, created_at, updated_at)", () => {
    for (const m of lower.matchAll(/grant\s+(?:insert|update)\s*\(([^)]*)\)/g)) {
      for (const bad of ["created_by", "created_at", "updated_at", " id", "title", "description"]) {
        expect(` ${m[1]}`, bad).not.toContain(bad.startsWith(" ") ? `${bad},` : bad);
      }
      const cols = m[1].split(",").map((c) => c.trim());
      expect(cols.every((c) => c === "kind" || c.startsWith("rule_")), cols.join()).toBe(true);
      expect(cols).toHaveLength(9);
    }
  });

  it("кожен revoke стоїть раніше за відповідний grant, а grant є для кожної публічної функції", () => {
    const sigs = [
      "template_rule_match(uuid, uuid[], uuid[], boolean, uuid[], boolean, uuid[], uuid[])",
      "template_rule_items(uuid, uuid, uuid[], uuid[], boolean, uuid[], boolean, uuid[], uuid[], int)",
      "save_dynamic_template(uuid, text, text, uuid, uuid[], uuid[], boolean, uuid[], boolean, uuid[], uuid[])",
      "freeze_template(uuid, jsonb)",
      "save_template(uuid, text, text, jsonb)",
      "template_list(uuid, text, uuid)",
    ];
    for (const s of sigs) {
      const rv = lower.indexOf(`revoke execute on function public.${s}`);
      const gr = lower.indexOf(`grant execute on function public.${s}`);
      expect(rv, `revoke ${s}`).toBeGreaterThan(-1);
      expect(gr, `grant ${s}`).toBeGreaterThan(rv);
    }
  });

  it("кількість create function = кількість revoke execute (жодна нова функція не лишилась із дефолтним public EXECUTE)", () => {
    const created = [...lower.matchAll(/create (?:or replace )?function public\.(\w+)\(/g)].map((m) => m[1]);
    const revoked = new Set([...lower.matchAll(/revoke execute on function public\.(\w+)\(/g)].map((m) => m[1]));
    expect(created.length).toBeGreaterThanOrEqual(9);
    for (const f of created) expect(revoked.has(f), f).toBe(true);
  });

  it("усередині функцій усі таблиці з префіксом public. (search_path порожній)", () => {
    for (const f of [
      "templates_rule_refs",
      "templates_kind_guard",
      "template_sections_kind_guard",
      "template_rule_match",
      "template_rule_items",
      "save_dynamic_template",
      "save_template",
      "freeze_template",
      "template_list",
    ]) {
      const b = block(f).toLowerCase();
      // from/join/update/into/delete from, після яких іде неквалiфiкований ідентифікатор-таблиця
      const bad = [...b.matchAll(/\b(?:from|join|update|insert\s+into|delete\s+from)\s+(?!public\.|unnest\b|jsonb_|\(|lateral\b|only\b|set\b)([a-z_][\w]*)/g)]
        .map((m) => m[1])
        // plpgsql: `into v_x` — змінні; `select ... into v_id` не match, бо немає from перед ним
        .filter((t) => !t.startsWith("v_"));
      expect(bad, `${f}: неквалiфiкованi таблиці`).toEqual([]);
    }
  });

  it("міграція не торкається даних і не видаляє таблиці", () => {
    expect(lower).not.toMatch(/\bdelete\s+from\s+public\.(templates|cards|template_saves)\b/);
    expect(lower).not.toMatch(/drop\s+table/);
    expect(lower).not.toMatch(/\balter\s+table[^;]*\bdisable\s+row\s+level\s+security/);
    expect(lower).not.toMatch(/\bupdate\s+public\.(templates|cards)\s+set\b[^;]*\bwhere\s+true\b/);
  });

  it("notify pgrst — останній виконуваний оператор", () => {
    const stmts = code.split(";").map((s) => s.trim()).filter(Boolean);
    expect(stmts[stmts.length - 1].toLowerCase()).toBe("notify pgrst, 'reload schema'");
  });

  it("міграція використовує порожній search_path скрізь, де є plpgsql/sql функція (кількість збігається)", () => {
    const fns = lower.match(/create (?:or replace )?function /g)?.length ?? 0;
    const sp = lower.match(/set search_path = ''/g)?.length ?? 0;
    expect(sp).toBe(fns);
    const invoker = lower.match(/security invoker/g)?.length ?? 0;
    expect(invoker).toBe(fns);
  });
});

describe("міграція dynamic_templates: check-обмеження й тригери", () => {
  it("shape-check охоплює обидва типи й усі 8 колонок правила для manual", () => {
    const b = lower.slice(lower.indexOf("add constraint templates_rule_shape_check"));
    const body = b.slice(0, b.indexOf(";"));
    for (const c of [
      "rule_group_id is null",
      "rule_member_ids = '{}'",
      "rule_album_ids = '{}'",
      "rule_exclude_album_ids = '{}'",
      "rule_tag_ids = '{}'",
      "rule_exclude_tag_ids = '{}'",
      "not rule_album_none",
      "not rule_exclude_album_none",
      "kind <> 'dynamic' or rule_group_id is not null",
    ]) {
      expect(body, c).toContain(c);
    }
  });

  it("albums-check забороняє одночасно включення (ids/none) і виключення (ids/none)", () => {
    const b = lower.slice(lower.indexOf("add constraint templates_rule_albums_check"));
    const body = b.slice(0, b.indexOf(";"));
    for (const c of ["rule_album_ids", "rule_album_none", "rule_exclude_album_ids", "rule_exclude_album_none", "not ("]) {
      expect(body, c).toContain(c);
    }
  });

  it("nulls-check покриває всі п'ять масивів", () => {
    const b = lower.slice(lower.indexOf("add constraint templates_rule_nulls_check"));
    const body = b.slice(0, b.indexOf(";"));
    for (const c of ["rule_member_ids", "rule_album_ids", "rule_exclude_album_ids", "rule_tag_ids", "rule_exclude_tag_ids"]) {
      expect(body, c).toContain(`array_position(${c}, null::uuid) is null`);
    }
  });

  it("тригер refs спрацьовує на insert і на update усіх колонок правила та kind", () => {
    const m = /create trigger templates_rule_refs_biu\s+before insert or update of ([^;]*?)\s+on public\.templates/i.exec(code);
    expect(m).not.toBeNull();
    for (const c of [
      "kind",
      "rule_group_id",
      "rule_member_ids",
      "rule_album_ids",
      "rule_album_none",
      "rule_exclude_album_ids",
      "rule_exclude_album_none",
      "rule_tag_ids",
      "rule_exclude_tag_ids",
    ]) {
      expect(m![1], c).toContain(c);
    }
  });

  it("refs-тригер: перевіряє учасниць і альбоми за гуртом, теги — за існуванням, соло — окремим кодом", () => {
    const b = block("templates_rule_refs");
    expect(b).toMatch(/members m[\s\S]*m\.group_id = new\.rule_group_id/);
    expect(b.match(/albums a[\s\S]*?a\.group_id = new\.rule_group_id/g)?.length).toBe(2);
    expect(b.match(/from public\.tags t/g)?.length).toBe(2);
    expect(b).toContain("kyo:template_rule_solo_members");
    expect(b.match(/kyo:template_rule_bad_ref/g)!.length).toBeGreaterThanOrEqual(5);
    // кількість знайдених = кількості в масиві, тож дублікати мають бути прибрані до порівняння
    const dedup = b.indexOf("select distinct");
    const firstCount = b.indexOf("select count(*)");
    expect(dedup).toBeGreaterThan(-1);
    expect(dedup).toBeLessThan(firstCount);
  });

  it("refs-тригер нормалізує всі п'ять масивів", () => {
    const b = block("templates_rule_refs");
    for (const c of ["rule_member_ids", "rule_album_ids", "rule_exclude_album_ids", "rule_tag_ids", "rule_exclude_tag_ids"]) {
      expect(b).toMatch(new RegExp(`new\\.${c}\\s*:=\\s*array\\(select distinct x from unnest\\(new\\.${c}\\)`));
    }
  });

  it("kind-guard: manual -> dynamic заборонено, dynamic -> manual дозволено", () => {
    const b = block("templates_kind_guard");
    expect(b).toContain("old.kind = 'manual' and new.kind = 'dynamic'");
    expect(b).toContain("kyo:template_kind_change");
    expect(b).not.toMatch(/old\.kind = 'dynamic'/);
  });

  it("помилки мають очікувані SQLSTATE", () => {
    const pairs: [string, string][] = [
      ["kyo:template_rule_bad_ref", "23503"],
      ["kyo:template_rule_solo_members", "23514"],
      ["kyo:template_kind_change", "23514"],
      ["kyo:template_dynamic_sections", "23514"],
      ["kyo:template_kind_mismatch", "23514"],
      ["kyo:template_too_big", "23514"],
      ["kyo:template_not_found", "42501"],
    ];
    for (const [msg, state] of pairs) {
      const all = [...code.matchAll(new RegExp(`raise exception '${msg}' using errcode = '(\\d+\\w*)'`, "g"))];
      expect(all.length, msg).toBeGreaterThan(0);
      for (const a of all) expect(a[1], msg).toBe(state);
    }
  });
});

describe("міграція dynamic_templates: template_rule_match", () => {
  const b = () => block("template_rule_match").toLowerCase().replace(/\s+/g, " ");

  it("розв'язок членів: {} = усі; інакше одиночна АБО юніт (card_members) — «Уся група» не проходить", () => {
    const s = b();
    expect(s).toContain("cardinality(coalesce(p_member_ids, '{}'::uuid[])) = 0");
    expect(s).toContain("or c.member_id = any(p_member_ids)");
    expect(s).toContain("exists (select 1 from public.card_members cm where cm.card_id = c.id and cm.member_id = any(p_member_ids))");
    // не має бути третьої гілки, що впускає картку без учасниці (member_id is null) за наявного фільтра
    expect(s).not.toMatch(/c\.member_id is null/);
  });

  it("включення альбомів: порожньо = всі; інакше id у списку АБО «Інше» (album_id is null) лише за прапорцем", () => {
    const s = b();
    expect(s).toContain("(cardinality(coalesce(p_album_ids, '{}'::uuid[])) = 0 and not coalesce(p_album_none, false))");
    expect(s).toContain("or c.album_id = any(p_album_ids)");
    expect(s).toContain("or (coalesce(p_album_none, false) and c.album_id is null)");
  });

  it("виключення альбомів не губить картки без альбому (NULL-безпечно) і окремо прибирає «Інше»", () => {
    const s = b();
    expect(s).toContain("and (c.album_id is null or not (c.album_id = any(coalesce(p_exclude_album_ids, '{}'::uuid[]))))");
    expect(s).toContain("and not (coalesce(p_exclude_album_none, false) and c.album_id is null)");
    // небезпечний варіант `not (c.album_id = any(...))` без `album_id is null or` не повинен траплятися
    const bare = [...s.matchAll(/not \(c\.album_id = any\(coalesce\(p_exclude_album_ids/g)];
    const guarded = [...s.matchAll(/c\.album_id is null or not \(c\.album_id = any\(coalesce\(p_exclude_album_ids/g)];
    expect(bare.length).toBe(guarded.length);
  });

  it("теги: включення — exists з any(p_tag_ids); виключення — not exists, не залежить від включення (сильніше)", () => {
    const s = b();
    expect(s).toContain("exists (select 1 from public.card_tags ct where ct.card_id = c.id and ct.tag_id = any(p_tag_ids))");
    expect(s).toContain("and not exists (select 1 from public.card_tags ct where ct.card_id = c.id and ct.tag_id = any(coalesce(p_exclude_tag_ids, '{}'::uuid[])))");
    // not exists не вкладений у гілку «or» включення
    expect(s.indexOf("and not exists")).toBeGreaterThan(s.indexOf("any(p_tag_ids)"));
  });

  it("усі умови з'єднані через and; фільтр гурту обов'язковий; функція stable і setof uuid", () => {
    const s = b();
    expect(s).toContain("where c.group_id = p_group_id");
    expect(s).toMatch(/returns setof uuid language sql stable/);
    expect(s).not.toMatch(/\bunion\b/);
  });

  it("p_group_id = null не повертає карток (c.group_id = null -> null)", () => {
    expect(b()).not.toMatch(/p_group_id is null|coalesce\(p_group_id/);
  });
});

describe("міграція dynamic_templates: RPC", () => {
  it("template_rule_items: matched_total рахується до limit; limit обмежено 1..1000; «Інше» в кінці", () => {
    const s = block("template_rule_items").toLowerCase().replace(/\s+/g, " ");
    expect(s).toContain("(count(*) over ())::int");
    expect(s).toContain("order by (c.album_id is null), a.year desc nulls last, a.release_date desc nulls last");
    expect(s.indexOf("order by")).toBeLessThan(s.indexOf("limit least(greatest("));
    expect(s).toContain("left join public.collection_items ci on ci.card_id = c.id and ci.user_id = p_owner");
  });

  it("template_rule_items фільтрує через template_rule_match, а не дублює логіку", () => {
    const s = block("template_rule_items");
    expect(s).toContain("public.template_rule_match(");
    expect(s).toContain("p_group_id, p_member_ids, p_album_ids, p_album_none");
  });

  it("save_dynamic_template: group null -> bad_ref; update лише kind = 'dynamic'; ліміт перевіряється після запису", () => {
    const s = block("save_dynamic_template");
    expect(s).toMatch(/if p_group_id is null then\s+raise exception 'kyo:template_rule_bad_ref'/);
    expect(s).toMatch(/where id = p_id and kind = 'dynamic'/);
    expect(s.indexOf("v_n > 1000")).toBeGreaterThan(s.indexOf("template_rule_match("));
    expect(s.indexOf("v_n > 1000")).toBeGreaterThan(s.indexOf("insert into public.templates"));
  });

  it("save_dynamic_template: insert не передає created_by вручну (його ставить БД за auth.uid())", () => {
    const s = block("save_dynamic_template");
    expect(s).not.toMatch(/created_by/);
  });

  it("save_dynamic_template не змінює kind при оновленні (manual не перетворюється)", () => {
    const s = block("save_dynamic_template");
    const upd = s.slice(s.indexOf("update public.templates"), s.indexOf("returning id into v_id;", s.indexOf("update public.templates")));
    expect(upd.replace(/where[\s\S]*/i, "")).not.toMatch(/\bkind\s*=/);
  });

  it("save_template: update лише kind = 'manual'; динамічний автора -> kind_mismatch, чужий -> not_found", () => {
    const s = block("save_template");
    expect(s).toMatch(/where id = p_id and kind = 'manual' returning id into v_id/);
    expect(s.indexOf("kyo:template_kind_mismatch")).toBeLessThan(s.indexOf("kyo:template_not_found"));
    expect(s).toContain("t.created_by = (select auth.uid())");
    // ліміти звичайного темплейту збережено
    expect(s).toContain("jsonb_array_length(p_sections) > 50");
    expect(s).toContain("jsonb_array_length(v_sec -> 'card_ids') > 100");
    expect(s).toContain("v_total > 1000");
  });

  it("freeze_template: скидає ВСІ колонки правила, працює лише з dynamic і викликає save_template у тій самій функції", () => {
    const s = block("freeze_template");
    for (const c of [
      "kind = 'manual'",
      "rule_group_id = null",
      "rule_member_ids = '{}'",
      "rule_album_ids = '{}'",
      "rule_exclude_album_ids = '{}'",
      "rule_tag_ids = '{}'",
      "rule_exclude_tag_ids = '{}'",
      "rule_album_none = false",
      "rule_exclude_album_none = false",
    ]) {
      expect(s, c).toContain(c);
    }
    expect(s).toContain("where id = p_id and kind = 'dynamic'");
    expect(s).toMatch(/return public\.save_template\(v_id, v_title, v_description, p_sections\)/);
    expect(s).toContain("kyo:template_not_found");
  });

  it("template_list: перевірка scope збережена; dynamic рахує через template_rule_match, manual — через template_cards; rule_missing", () => {
    const s = block("template_list").toLowerCase().replace(/\s+/g, " ");
    expect(s).toContain("p_scope not in ('mine', 'all')");
    expect(s).toContain("kyo:template_bad_scope");
    expect(s).toContain("where t.kind = 'manual' and tc.template_id = t.id");
    expect(s).toContain("where t.kind = 'dynamic'");
    expect(s).toContain("t.kind = 'dynamic' and not exists (select 1 from public.groups g2 where g2.id = t.rule_group_id)");
    // порядок сортування і видимість як раніше
    expect(s).toContain("(p_scope = 'all' or t.created_by = p_owner or os.user_id is not null)");
  });

  it("template_list: «sections» для dynamic враховує «Інше» (+1) і не падає на порожньому результаті", () => {
    const s = block("template_list").toLowerCase().replace(/\s+/g, " ");
    expect(s).toContain("count(distinct dc.album_id) + case when bool_or(dc.album_id is null) then 1 else 0 end");
    expect(s).toContain("coalesce(dsec.n, 0)");
  });
});
