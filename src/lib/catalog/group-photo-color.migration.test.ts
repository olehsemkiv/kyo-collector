import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  join(process.cwd(), "supabase/migrations/20261221000000_group_photo_album_color.sql"),
  "utf8",
);
const code = sql
  .split(/\r?\n/)
  .filter((l) => !l.trim().startsWith("--"))
  .join("\n")
  .toLowerCase();

describe("міграція group_photo_album_color", () => {
  it("groups.photo_path: колонка, check, унікальний індекс, тригер перевірки власного шляху", () => {
    expect(code).toContain("add column if not exists photo_path text");
    expect(code).toContain("add constraint groups_photo_path_check");
    expect(code).toContain("create unique index if not exists groups_photo_path_key on public.groups (photo_path)");
    expect(code).toContain("create trigger groups_check_photo_path before insert or update of photo_path on public.groups");
    expect(code).toContain("execute function public.check_catalog_image_path()");
  });

  it("права: лише update потрібних колонок, без insert і без нових таблиць", () => {
    expect(code).toContain("grant update (photo_path) on public.groups to authenticated");
    expect(code).toContain("grant update (cover_color) on public.albums to authenticated");
    expect(code).not.toMatch(/grant insert/);
    expect(code).not.toMatch(/create table|truncate|drop (table|column)/);
  });

  it("albums.cover_color: check hex, тригер скидання, функція без EXECUTE для клієнтів", () => {
    expect(code).toContain("add column if not exists cover_color text");
    expect(code).toContain("cover_color ~ '^#[0-9a-f]{6}$'");
    expect(code).toContain("create trigger albums_cover_color_reset before update of cover_path on public.albums");
    expect(code).toContain("revoke execute on function public.albums_cover_color_reset() from public, anon, authenticated");
    expect(code).toContain("set search_path = ''");
  });
});
