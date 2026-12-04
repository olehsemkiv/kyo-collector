import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/image", () => ({
  default: (p: { src: string; alt: string; className?: string }) =>
    createElement("img", { src: p.src, alt: p.alt, className: p.className }),
}));

import type { ProfileFavorites } from "@/lib/profile/favorites";
import type { Profile } from "@/lib/types/profile";
import { ProfileBanner } from "./profile-banner";

const SB = "https://abc.supabase.co";
const COVER = "11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.webp";
const base: Profile = {
  id: "u1",
  username: "bob",
  display_name: "Боб Іваненко",
  avatar_url: null,
  created_at: "2026-03-01T00:00:00Z",
};
const none: ProfileFavorites = { memberId: null, albumId: null, member: null, album: null };
const grp = { id: "g1", name: "IVE", kind: "group" as const };
const member = { id: "m1", name: "Wonyoung", photo_path: null, group: grp };
const album = { id: "a1", title: "Love Dive", year: 2022, cover_path: COVER, group: grp };
const render = (isOwner: boolean, favorites: ProfileFavorites = none, owner: Profile = base) =>
  renderToStaticMarkup(createElement(ProfileBanner, { owner, isOwner, favorites }));

beforeEach(() => vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", SB));
afterEach(() => vi.unstubAllEnvs());

describe("ProfileBanner: фон", () => {
  it("з обкладинкою улюбленого альбому: розмитий aria-hidden шар + скрим", () => {
    const html = render(true, { memberId: null, albumId: "a1", member: null, album });
    expect(html).toContain("blur-2xl");
    expect(html).toContain(`${SB}/storage/v1/object/public/catalog/${COVER}`);
    expect(html).toContain("hero-scrim");
    expect(html).toMatch(/<div aria-hidden="true"[^>]*><img[^>]*blur-2xl/);
  });

  it("без альбому: лише градієнт (hero-bg), без шару обкладинки", () => {
    const html = render(true, { ...none, memberId: "m1", member });
    expect(html).toContain("hero-bg");
    expect(html).not.toContain("blur-2xl");
    expect(html).not.toContain("hero-scrim");
  });

  it("альбом без обкладинки або з некоректним шляхом -> градієнт", () => {
    for (const cover_path of [null, "../../etc/passwd", "evil.webp", "http://x/y.webp"]) {
      const html = render(true, { ...none, albumId: "a1", album: { ...album, cover_path } });
      expect(html, String(cover_path)).not.toContain("blur-2xl");
    }
  });

  it("без NEXT_PUBLIC_SUPABASE_URL не падає й без обкладинки", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    const html = render(true, { ...none, albumId: "a1", album });
    expect(html).not.toContain("blur-2xl");
  });
});

describe("ProfileBanner: портрет", () => {
  it("без аватара: ініціали (2 літери) на градієнті, без <img>", () => {
    const html = render(true);
    expect(html).toContain(">БІ<");
    expect(html).toContain("from-accent");
    expect(html).not.toContain("<img");
  });

  it("одне слово в імені -> одна літера", () => {
    expect(render(true, none, { ...base, display_name: "боб" })).toContain(">Б<");
  });

  it("нерендерабельний URL аватара -> ініціали", () => {
    const html = render(true, none, { ...base, avatar_url: "http://evil.example/a.png" });
    expect(html).toContain(">БІ<");
    expect(html).not.toContain("evil.example");
  });

  it("Google-аватар: підміна розміру на =s640-c, alt = ім'я", () => {
    const html = render(true, none, {
      ...base,
      avatar_url: "https://lh3.googleusercontent.com/a/xyz=s96-c",
    });
    expect(html).toContain("=s640-c");
    expect(html).not.toContain("=s96-c");
    expect(html).toContain('alt="Боб Іваненко"');
    expect(html).not.toContain(">БІ<");
  });
});

describe("ProfileBanner: улюблені, крайові випадки", () => {
  it("друг з улюбленими: посилання під /u/<username>/groups", () => {
    const html = render(false, { memberId: "m1", albumId: "a1", member, album });
    expect(html).toContain('href="/u/bob/groups/g1?member=m1"');
    expect(html).toContain('href="/u/bob/groups/g1?album=a1"');
    expect(html).not.toContain('href="/groups/g1');
  });

  it("лише учасниця: альбому немає", () => {
    const html = render(true, { ...none, memberId: "m1", member });
    expect(html).toContain("Улюблена учасниця");
    expect(html).not.toContain("Улюблений альбом");
    expect(html).not.toContain("Оберіть улюблену");
  });

  it("лише альбом: учасниці немає", () => {
    const html = render(false, { ...none, albumId: "a1", album });
    expect(html).toContain("Улюблений альбом");
    expect(html).not.toContain("Улюблена учасниця");
  });

  it("видалена учасниця (member = null, id null): друг нічого, власник підказка", () => {
    const gone: ProfileFavorites = { memberId: null, albumId: null, member: null, album: null };
    expect(render(false, gone)).not.toContain("Улюблен");
    expect(render(true, gone)).toContain("Оберіть улюблену учасницю й альбом");
  });

  it("учасниця без гурту (група недоступна) не ламає рендер і не показується", () => {
    const html = render(false, { ...none, memberId: "m1", member: { ...member, group: null } });
    expect(html).not.toContain("Улюблена учасниця");
    expect(html).toContain("<h1");
  });

  it("альбом без року: лише назва", () => {
    const html = render(true, { ...none, albumId: "a1", album: { ...album, year: null } });
    expect(html).toContain(">Love Dive<");
    expect(html).not.toContain("Love Dive · ");
  });
});

describe("ProfileBanner: безпека й посилання", () => {
  it("username зі спецсимволами кодується у посиланнях друга (крім collection)", () => {
    const html = render(false, none, { ...base, username: "a/b?c" });
    expect(html).toContain('href="/u/a%2Fb%3Fc/groups"');
    expect(html).toContain('href="/u/a%2Fb%3Fc/templates"');
  });

  it("ім'я з HTML екранується", () => {
    const html = render(true, none, { ...base, display_name: "<script>x</script>" });
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("три головні кнопки є і в друга, і в власника", () => {
    for (const o of [true, false]) {
      const html = render(o);
      for (const t of [">Колекція<", ">Гурти<", ">Темплейти<"]) expect(html).toContain(t);
    }
  });

  it("«Редагувати» (aria-label) і /add лише у власника", () => {
    expect(render(true)).toContain('aria-label="Редагувати профіль"');
    expect(render(false)).not.toContain("Редагувати профіль");
    expect(render(false)).not.toContain('aria-label="Додати картку"');
  });

  it("рік «З нами з» береться в UTC (31 грудня)", () => {
    expect(render(true, none, { ...base, created_at: "2025-12-31T23:30:00Z" })).toContain("З нами з 2025");
  });
});
