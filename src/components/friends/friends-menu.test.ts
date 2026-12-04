import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  meId: null as string | null,
  friends: { items: [] as unknown[], error: false },
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/auth/dal", () => ({ getCurrentUserIdSafe: async () => state.meId }));
vi.mock("@/lib/friends/queries", () => ({ listFriends: async () => state.friends }));

import { FriendsMenu } from "./friends-menu";

const row = (id: string, username: string, name: string) => ({
  id,
  username,
  display_name: name,
  avatar_url: null,
  cards: 1,
  copies: 1,
});
const render = async (placement: "sidebar" | "header") =>
  renderToStaticMarkup(await FriendsMenu({ placement }));

beforeEach(() => {
  state.meId = "m";
  state.friends = {
    items: [row("m", "me", "Я"), row("b", "bob", "Богдан"), row("a", "ann", "Анна")],
    error: false,
  };
});

describe("FriendsMenu", () => {
  it("sidebar: закритий <details>, текст «Друзі», друзі без мене", async () => {
    const m = await render("sidebar");
    expect(m).toMatch(/^<details(?![^>]*\sopen)/);
    expect(m).toContain("Друзі");
    expect(m).toContain('href="/u/ann"');
    expect(m).toContain('href="/u/bob"');
    expect(m).not.toContain('href="/u/me"');
  });
  it("список відсортований за ім'ям", async () => {
    const m = await render("sidebar");
    expect(m.indexOf('href="/u/ann"')).toBeLessThan(m.indexOf('href="/u/bob"'));
  });
  it("лише я — порожній стан без посилань", async () => {
    state.friends = { items: [row("m", "me", "Я")], error: false };
    const m = await render("sidebar");
    expect(m).toContain("Поки що тут нікого");
    expect(m).not.toContain('href="/u/');
  });
  it("помилка або meId = null — повідомлення, <details> є", async () => {
    state.friends = { items: [], error: true };
    let m = await render("sidebar");
    expect(m).toContain("Не вдалося завантажити список друзів");
    expect(m).toMatch(/^<details/);
    state.friends = { items: [row("a", "ann", "Анна")], error: false };
    state.meId = null;
    m = await render("header");
    expect(m).toContain("Не вдалося завантажити список друзів");
    expect(m).toMatch(/^<details/);
    expect(m).not.toContain("Друзі (");
  });
  it("header: видимий текст «Друзі (2)» без aria-hidden", async () => {
    const m = await render("header");
    expect(m).toContain("Друзі (2)");
    expect(m).not.toMatch(/<[^>]*aria-hidden="true"[^>]*>Друзі \(2\)/);
  });
  it("summary без aria-label і aria-current", async () => {
    for (const p of ["sidebar", "header"] as const) {
      const summary = /<summary[^>]*>/.exec(await render(p))![0];
      expect(summary).not.toContain("aria-label");
      expect(summary).not.toContain("aria-current");
    }
  });
});
