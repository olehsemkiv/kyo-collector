import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  pathname: "/",
  user: null as null | { profile: { username: string; display_name: string; avatar_url: string | null } },
  meId: null as string | null,
  friends: { items: [] as unknown[], error: false },
}));
vi.mock("next/navigation", () => ({
  usePathname: () => state.pathname,
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/auth/dal", () => ({
  getCurrentUserSafe: async () => state.user,
  getCurrentUserIdSafe: async () => state.meId,
}));
vi.mock("@/lib/friends/queries", () => ({ listFriends: async () => state.friends }));

import { FriendsMenu } from "@/components/friends/friends-menu";
import { MenuDisclosure } from "@/components/ui/menu-disclosure";
import { UserMenu } from "./user-menu";

const row = (id: string, username: string, name: string) => ({
  id,
  username,
  display_name: name,
  avatar_url: null,
  cards: 1,
  copies: 1,
});
const render = async (el: Promise<React.ReactElement | null>) => renderToStaticMarkup((await el) ?? h("i"));

beforeEach(() => {
  state.pathname = "/";
  state.user = { profile: { username: "me", display_name: "Я", avatar_url: null } };
  state.meId = "m";
  state.friends = { items: [row("m", "me", "Я"), row("a", "ann", "Анна"), row("b", "bob", "Богдан")], error: false };
});

describe("перемикач теми в меню", () => {
  it("мобільне меню (header) містить радіогрупу теми, сайдбарне — ні (там окрема кнопка)", async () => {
    const header = await render(UserMenu({ placement: "header" }));
    expect(header).toContain('role="radiogroup"');
    expect(header).toContain("Як у системі");
    expect(await render(UserMenu({ placement: "sidebar" }))).not.toContain("radiogroup");
  });
});

describe("UserMenu", () => {
  it("вихід — POST /auth/signout, профіль веде на /u/<me>", async () => {
    const m = await render(UserMenu({ placement: "sidebar" }));
    expect(m).toContain('<form action="/auth/signout" method="POST">');
    expect(m).toContain("Вийти");
    expect(m).toContain('href="/u/me"');
    expect(m).toContain('aria-label="Моє меню: Я"');
  });
  it("«Налаштування» лише в шапці (у сайдбарі окрема іконка)", async () => {
    expect(await render(UserMenu({ placement: "sidebar" }))).not.toContain('href="/settings"');
    expect(await render(UserMenu({ placement: "header" }))).toContain('href="/settings"');
  });
  it("без профілю — мінімальне меню з «Налаштування» і «Вийти»", async () => {
    state.user = null;
    const m = await render(UserMenu({ placement: "sidebar" }));
    expect(m).toContain('<form action="/auth/signout" method="POST">');
    expect(m).toContain("Вийти");
    expect(m).toContain('href="/settings"');
    expect(m).not.toContain("Мій профіль");
  });
});

describe("друзі без себе (FriendsMenu)", () => {
  for (const placement of ["sidebar", "header"] as const) {
    it(`${placement}: себе немає, чужі є`, async () => {
      const m = await render(FriendsMenu({ placement }));
      expect(m).not.toContain('href="/u/me"');
      expect(m).toContain('href="/u/ann"');
      expect(m).toContain('href="/u/bob"');
    });
  }
  it("лише я — порожній стан; помилка — повідомлення, <details> лишається", async () => {
    state.friends = { items: [row("m", "me", "Я")], error: false };
    const empty = await render(FriendsMenu({ placement: "sidebar" }));
    expect(empty).toContain("Поки що тут нікого");
    expect(empty).not.toContain('href="/u/');
    state.friends = { items: [], error: true };
    expect(await render(FriendsMenu({ placement: "sidebar" }))).toContain("Не вдалося завантажити список друзів");
    state.friends = { items: [row("a", "ann", "Анна")], error: false };
    state.meId = null;
    const noMe = await render(FriendsMenu({ placement: "header" }));
    expect(noMe).toContain("Не вдалося завантажити список друзів");
    expect(noMe).toMatch(/^<details/);
  });
});

describe("MenuDisclosure (SSR)", () => {
  it("<details> закритий, summary з aria-label, вміст у панелі", () => {
    const m = renderToStaticMarkup(
      h(MenuDisclosure, { label: "Меню", summary: "x", children: h("span", null, "вміст") }),
    );
    expect(m).toMatch(/^<details(?![^>]*\sopen)/);
    expect(m).toContain('<summary aria-label="Меню"');
    expect(m).toContain("вміст");
  });
});
