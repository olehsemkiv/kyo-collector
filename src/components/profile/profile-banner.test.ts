import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/image", () => ({
  default: (p: { src: string; alt: string }) => createElement("img", { src: p.src, alt: p.alt }),
}));

import type { ProfileFavorites } from "@/lib/profile/favorites";
import type { Profile } from "@/lib/types/profile";
import { ProfileBanner } from "./profile-banner";

const owner: Profile = {
  id: "u1",
  username: "bo b",
  display_name: "Богдан",
  avatar_url: null,
  created_at: "2026-03-01T00:00:00Z",
};
const none: ProfileFavorites = { memberId: null, albumId: null, member: null, album: null };
const grp = { id: "g1", name: "IVE", kind: "group" as const };
const solo = { id: "g2", name: "IU", kind: "solo" as const };
const fav: ProfileFavorites = {
  memberId: "m1",
  albumId: "a1",
  member: { id: "m1", name: "Wonyoung", photo_path: null, group: grp },
  album: { id: "a1", title: "Love Dive", year: 2022, cover_path: null, group: grp },
};
const render = (isOwner: boolean, favorites = none) =>
  renderToStaticMarkup(createElement(ProfileBanner, { owner, isOwner, favorites }));

describe("ProfileBanner", () => {
  it("один h1 з ім'ям, чипи, рік", () => {
    const html = render(true);
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toContain(">Богдан</h1>");
    expect(html).toContain("@bo b");
    expect(html).toContain("З нами з 2026");
  });

  it("власник: /cards, /groups, /templates, Редагувати й Додати", () => {
    const html = render(true);
    expect(html).toContain('href="/cards"');
    expect(html).toContain('href="/groups"');
    expect(html).toContain('href="/templates"');
    expect(html).toContain('href="/settings"');
    expect(html).toContain('href="/add"');
    expect(html).toContain("Редагувати");
  });

  it("друг: посилання під /u/<username>, без Редагувати й Додати", () => {
    const html = render(false);
    const u = "/u/bo%20b";
    expect(html).toContain('href="/u/bo b/collection"');
    expect(html).toContain(`href="${u}/groups"`);
    expect(html).toContain(`href="${u}/templates"`);
    expect(html).not.toContain('href="/settings"');
    expect(html).not.toContain('href="/add"');
    expect(html).not.toContain("Редагувати");
  });

  it("улюблені: посилання з ?member= / ?album=, соло без гурту", () => {
    const html = render(true, fav);
    expect(html).toContain('href="/groups/g1?member=m1"');
    expect(html).toContain('href="/groups/g1?album=a1"');
    expect(html).toContain("Wonyoung · IVE");
    expect(html).toContain("Love Dive · 2022");
    const s = render(true, { ...fav, member: { ...fav.member!, name: "IU", group: solo } });
    expect(s).toContain(">IU<");
    expect(s).not.toContain("IU · IU");
  });

  it("без улюблених: у власника підказка на /settings, у друга нічого", () => {
    expect(render(true)).toContain("Оберіть улюблену учасницю й альбом");
    const friend = render(false);
    expect(friend).not.toContain("Оберіть улюблену");
    expect(friend).not.toContain("Улюблена учасниця");
  });

  it("фон-обкладинка aria-hidden лише з валідним шляхом; без капсу й «Налаштування»", () => {
    const html = render(true);
    expect(html).not.toContain("blur-2xl");
    expect(html).not.toContain("Налаштування");
    expect(html).not.toMatch(/uppercase/);
  });
});
