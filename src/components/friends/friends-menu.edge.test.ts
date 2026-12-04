import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  meId: null as string | null,
  pathname: "/",
  friends: { items: [] as unknown[], error: false },
}));
vi.mock("next/navigation", () => ({
  usePathname: () => state.pathname,
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/auth/dal", () => ({ getCurrentUserIdSafe: async () => state.meId }));
vi.mock("@/lib/friends/queries", () => ({ listFriends: async () => state.friends }));

import { FriendsMenu } from "./friends-menu";

const row = (id: string, username: string, name: string) => ({
  id, username, display_name: name, avatar_url: null, cards: 2, copies: 2,
});
const render = async (placement: "sidebar" | "header") =>
  renderToStaticMarkup(await FriendsMenu({ placement }));

beforeEach(() => {
  state.meId = "m";
  state.pathname = "/";
  state.friends = {
    items: [row("m", "mee", "Aaa"), row("b", "bob", "Богдан"), row("a", "ann", "Анна")],
    error: false,
  };
});

describe("FriendsMenu: крайові випадки", () => {
  it("себе немає навіть коли я перший за алфавітом", async () => {
    const m = await render("sidebar");
    expect(m).not.toContain("/u/mee");
    expect(m).not.toContain("Aaa");
  });
  it("порожній стан: у header немає лічильника, у sidebar немає посилань", async () => {
    state.friends = { items: [row("m", "mee", "Я")], error: false };
    expect(await render("header")).not.toMatch(/Друзі \(/);
    expect(await render("sidebar")).not.toContain('href="/u/');
  });
  it("помилка з непорожніми items — друзів не показуємо, без лічильника і підсвітки", async () => {
    state.friends = { items: [row("a", "ann", "Анна")], error: true };
    state.pathname = "/u/ann";
    for (const p of ["sidebar", "header"] as const) {
      const m = await render(p);
      expect(m).toContain("Не вдалося завантажити список друзів");
      expect(m).not.toContain('href="/u/ann"');
      expect(m).not.toContain("переглядаєте профіль друга");
      expect(m).not.toContain("Друзі (");
    }
  });
  it("meId = null: усі рядки вважаються іншими, але показано помилку", async () => {
    state.meId = null;
    const m = await render("sidebar");
    expect(m).toContain("Не вдалося завантажити список друзів");
    expect(m).not.toContain('href="/u/bob"');
  });
  it("підсвітка пункту на /u/<друг>/collection, але не на /u/<я>", async () => {
    state.pathname = "/u/ann/collection";
    expect(await render("sidebar")).toContain("переглядаєте профіль друга");
    state.pathname = "/u/mee/collection";
    expect(await render("sidebar")).not.toContain("переглядаєте профіль друга");
  });
  it("для sidebar і header різні id заголовка (aria-labelledby)", async () => {
    const s = await render("sidebar");
    const h = await render("header");
    expect(s).toContain("friends-menu-title-sidebar");
    expect(h).toContain("friends-menu-title-header");
  });
  it("лічильник у header = кількість друзів без мене", async () => {
    expect(await render("header")).toContain("Друзі (2)");
  });
});
