import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => state.pathname }));

import { FriendLink } from "@/components/friends/friend-link";
import type { FriendRow } from "@/lib/friends/list";
import { FRIENDS_NAV, sidebarItemClasses } from "./nav-items";
import { MobileNav } from "./mobile-nav";
import { SidebarNav, SidebarSettingsLink } from "./sidebar-nav";

const html = (el: React.ReactElement) => renderToStaticMarkup(el);
const current = (markup: string) =>
  [...markup.matchAll(/<a [^>]*aria-current="page"[^>]*>[\s\S]*?<\/a>/g)].map((m) => m[0]);

const friend: FriendRow = {
  id: "f1",
  username: "ann",
  display_name: "Анна",
  avatar_url: null,
  cards: 3,
  copies: 4,
};

beforeEach(() => {
  state.pathname = "/";
});

describe("SidebarNav / MobileNav", () => {
  it("6 пунктів, на / активна лише «Головна»", () => {
    for (const C of [SidebarNav, MobileNav]) {
      const m = html(h(C));
      expect(m.match(/<a /g)).toHaveLength(6);
      const cur = current(m);
      expect(cur).toHaveLength(1);
      expect(cur[0]).toContain('href="/"');
    }
  });
  it("розділи друга підсвічують відповідний пункт", () => {
    state.pathname = "/u/ann/groups/abc";
    const cur = current(html(h(SidebarNav)));
    expect(cur).toHaveLength(1);
    expect(cur[0]).toContain('href="/groups"');
  });
  it("профіль друга нічого не підсвічує", () => {
    state.pathname = "/u/ann";
    expect(current(html(h(SidebarNav)))).toHaveLength(0);
    expect(current(html(h(MobileNav)))).toHaveLength(0);
  });
  it("іконки приховані від читачів екрана, підписи текстом", () => {
    const m = html(h(SidebarNav));
    expect(m).toContain('aria-hidden="true"');
    expect(m).toContain("Мої гурти");
    expect(html(h(MobileNav))).toContain(">Гурти<");
  });
  it("налаштування: aria-label і aria-current", () => {
    expect(html(h(SidebarSettingsLink))).toContain('aria-label="Налаштування"');
    state.pathname = "/settings";
    expect(html(h(SidebarSettingsLink))).toContain('aria-current="page"');
  });
});

describe("SidebarNav з trailing", () => {
  it("сьомий <li> містить trailing, посилань лишається 6", () => {
    const m = html(h(SidebarNav as React.FC<{ trailing?: React.ReactNode }>, { trailing: h("button", { id: "tr" }, "Друзі") }));
    expect(m.match(/<li[ >]/g)).toHaveLength(7);
    expect(m.match(/<a /g)).toHaveLength(6);
    expect(m).toMatch(/<li><button id="tr">Друзі<\/button><\/li><\/ul>/);
  });
  it("без trailing — 6 <li>; MobileNav — 6 пунктів", () => {
    expect(html(h(SidebarNav)).match(/<li[ >]/g)).toHaveLength(6);
    expect(html(h(MobileNav)).match(/<a /g)).toHaveLength(6);
  });
  it("клас пункту спільний для Link розділу", () => {
    expect(html(h(SidebarNav))).toContain(`class="${sidebarItemClasses}"`);
    expect(FRIENDS_NAV.label).toBe("Друзі");
  });
});

describe("друзі", () => {
  it("aria-current: page на профілі, true на підсторінці, інакше немає", () => {
    const render = () => html(h(FriendLink, { friend, children: "x" }));
    state.pathname = "/u/ann";
    expect(render()).toContain('aria-current="page"');
    state.pathname = "/u/ann/collection";
    expect(render()).toContain('aria-current="true"');
    state.pathname = "/u/bob";
    expect(render()).not.toContain("aria-current");
    state.pathname = "/cards";
    expect(render()).not.toContain("aria-current");
  });
  it("посилання веде на профіль", () => {
    expect(html(h(FriendLink, { friend, children: "x" }))).toContain('href="/u/ann"');
  });
});

describe("старі компоненти друзів прибрано", () => {
  const root = process.cwd();
  it("sidebar.tsx не посилається на sidebar-friends", () => {
    expect(readFileSync(join(root, "src/app/(app)/sidebar.tsx"), "utf8")).not.toContain("sidebar-friends");
  });
  it("файлів sidebar-friends/mobile-friends немає", () => {
    expect(existsSync(join(root, "src/components/friends/sidebar-friends.tsx"))).toBe(false);
    expect(existsSync(join(root, "src/components/friends/mobile-friends.tsx"))).toBe(false);
  });
  it("friend-link.tsx не експортує SidebarFriendLink", () => {
    expect(readFileSync(join(root, "src/components/friends/friend-link.tsx"), "utf8")).not.toContain("SidebarFriendLink");
  });
});
