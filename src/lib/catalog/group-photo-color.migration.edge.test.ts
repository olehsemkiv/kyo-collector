import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const sql = read("supabase/migrations/20261221000000_group_photo_album_color.sql");
const code = sql
  .split(/\r?\n/)
  .filter((l) => !l.trim().startsWith("--"))
  .join("\n")
  .toLowerCase();
const stmts = code.split(";").map((s) => s.replace(/\s+/g, " ").trim()).filter(Boolean);

/** Регулярка зі шматка check-а (підставляємо в JS-RegExp те саме, що перевіряє Postgres). */
function checkRegex(name: string): RegExp {
  const m = new RegExp(`constraint ${name} check \\(.*? ~ '([^']+)'`).exec(stmts.find((s) => s.includes(`add constraint ${name}`)) ?? "");
  expect(m, name).not.toBeNull();
  return new RegExp(m![1]);
}

describe("міграція 23: права й безпека", () => {
  it("є лише два grant-и, обидва update окремої колонки для authenticated", () => {
    const grants = stmts.filter((s) => s.startsWith("grant"));
    expect(grants.sort()).toEqual([
      "grant update (cover_color) on public.albums to authenticated",
      "grant update (photo_path) on public.groups to authenticated",
    ]);
  });
  it("нічого не віддає anon/public і не має grant all / на всю таблицю", () => {
    expect(code).not.toMatch(/to (anon|public)\b/);
    expect(code).not.toMatch(/grant (all|select|delete|truncate|references|trigger)/);
    expect(code).not.toMatch(/grant update on/);
  });
  it("RLS не змінюється: жодних policy / disable rls", () => {
    expect(code).not.toMatch(/create policy|alter policy|drop policy|disable row level security/);
  });
  it("тригерна функція: security invoker, порожній search_path, EXECUTE відкликано", () => {
    const fn = stmts.find((s) => s.includes("create or replace function public.albums_cover_color_reset"))!;
    expect(fn).toContain("security invoker");
    expect(fn).not.toContain("security definer");
    expect(fn).toContain("set search_path = ''");
    expect(stmts).toContain("revoke execute on function public.albums_cover_color_reset() from public, anon, authenticated");
  });
  it("тригер скидання: лише на update of cover_path, скидає колір лише коли cover_path = null", () => {
    const fn = stmts.find((s) => s.includes("create or replace function public.albums_cover_color_reset"))!;
    expect(fn).toContain("if new.cover_path is null then");
    expect(fn).not.toContain("is not distinct from old.cover_color");
    expect(fn).toContain("new.cover_color := null");
    expect(stmts.find((s) => s.startsWith("create trigger albums_cover_color_reset"))).toBe(
      "create trigger albums_cover_color_reset before update of cover_path on public.albums for each row execute function public.albums_cover_color_reset()",
    );
  });
  it("тригер власного шляху для groups: before insert or update of photo_path, for each row", () => {
    expect(stmts.find((s) => s.startsWith("create trigger groups_check_photo_path"))).toBe(
      "create trigger groups_check_photo_path before insert or update of photo_path on public.groups for each row execute function public.check_catalog_image_path()",
    );
  });
});

describe("міграція 23: check-и", () => {
  const U = "0123456789abcdef0123456789abcdef".replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
  it("groups_photo_path_check приймає <uuid>/<uuid>.webp|jpg, відкидає решту", () => {
    const re = checkRegex("groups_photo_path_check");
    expect(re.test(`${U}/${U}.webp`)).toBe(true);
    expect(re.test(`${U}/${U}.jpg`)).toBe(true);
    for (const bad of [
      `${U}/${U}.png`,
      `${U}/${U}.webp/x`,
      `../${U}.webp`,
      `${U}/../${U}.webp`,
      `${U.toUpperCase()}/${U}.webp`,
      `${U}/${U}.webp\n`,
      `x${U}/${U}.webp`,
      `${U}//${U}.webp`,
      "",
      "a/b.webp",
    ]) {
      expect(re.test(bad), JSON.stringify(bad)).toBe(false);
    }
  });
  it("шаблон групи ідентичний шаблону albums/members з міграції catalog_extras", () => {
    const extras = read("supabase/migrations/20261209000000_catalog_extras.sql").toLowerCase().replace(/\s+/g, " ");
    const mine = /~ '(\^[^']+)'/.exec(stmts.find((s) => s.includes("add constraint groups_photo_path_check"))!)![1];
    expect(extras).toContain(mine);
  });
  it("albums_cover_color_check: null або #rrggbb нижнім регістром", () => {
    const re = checkRegex("albums_cover_color_check");
    for (const ok of ["#000000", "#a1b2c3", "#ffffff"]) expect(re.test(ok)).toBe(true);
    for (const bad of ["#A1B2C3", "#fff", "red", "#a1b2c", "#a1b2c3d", "a1b2c3", "", "#a1b2c3\n;", " #a1b2c3", "#g1b2c3"]) {
      expect(re.test(bad), JSON.stringify(bad)).toBe(false);
    }
    expect(stmts.find((s) => s.includes("add constraint albums_cover_color_check"))).toContain("cover_color is null or");
  });
  it("збігається з sanitizeCoverColor у застосунку", async () => {
    const { sanitizeCoverColor } = await import("./cover-color");
    const re = checkRegex("albums_cover_color_check");
    for (const v of ["#a1b2c3", "#A1B2C3", "#fff", "x", "#a1b2c3\n"]) {
      expect(sanitizeCoverColor(v) !== null, v).toBe(re.test(v) && !v.includes("\n"));
    }
  });
});

describe("міграція 23: ідемпотентність", () => {
  it("кожне add column/constraint/index/trigger має захист від повтору", () => {
    expect(code.match(/add column/g)!.length).toBe(code.match(/add column if not exists/g)!.length);
    for (const s of stmts.filter((x) => x.includes("add constraint"))) {
      const name = /add constraint (\w+)/.exec(s)![1];
      expect(stmts.some((x) => x.includes(`drop constraint if exists ${name}`)), name).toBe(true);
    }
    expect(code).toContain("create unique index if not exists");
    for (const s of stmts.filter((x) => x.startsWith("create trigger"))) {
      const name = /create trigger (\w+)/.exec(s)![1];
      expect(stmts.some((x) => x.startsWith(`drop trigger if exists ${name}`)), name).toBe(true);
    }
    expect(code).toContain("notify pgrst, 'reload schema'");
  });
  it("нічого не видаляє даних", () => {
    expect(code).not.toMatch(/drop (table|column|function|index)|delete from|truncate|update public\./);
  });
});

describe("dev-скрипти 23", () => {
  it("23_report.sql не комітить змін (відкат через raise exception)", () => {
    const r = read("supabase/dev/23_report.sql").toLowerCase();
    expect(r).toContain("raise exception");
    expect(r).not.toMatch(/\bcommit\b/);
  });
});
