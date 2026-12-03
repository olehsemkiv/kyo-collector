import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => state.pathname }));

import { SidebarFriendLink, FriendLink } from "@/components/friends/friend-link";
import type { Friend } from "@/lib/friends/list";
import { MobileNav } from "./mobile-nav";
import { SidebarNav, SidebarSettingsLink } from "./sidebar-nav";

const html = (el: React.ReactElement) => renderToStaticMarkup(el);
const current = (markup: string) =>
  [...markup.matchAll(/<a [^>]*aria-current="page"[^>]*>[\s\S]*?<\/a>/g)].map((m) => m[0]);

const friend: Friend = {
  id: "f1",
  username: "ann",
  display_name: "Анна",
  avatar_url: null,
  cards: 3,
  copies: 4,
  isMe: false,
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

describe("друзі", () => {
  it("aria-current: page на профілі, true на підсторінці, інакше немає", () => {
    const render = () => html(h(SidebarFriendLink, { friend, counts: "3 картки", avatar: null, name: "Анна" }));
    state.pathname = "/u/ann";
    expect(render()).toContain('aria-current="page"');
    state.pathname = "/u/ann/collection";
    expect(render()).toContain('aria-current="true"');
    state.pathname = "/u/bob";
    expect(render()).not.toContain("aria-current");
    state.pathname = "/cards";
    expect(html(h(FriendLink, { friend, children: "x" }))).not.toContain("aria-current");
  });
  it("посилання веде на профіль, є title з лічильниками", () => {
    const m = html(h(SidebarFriendLink, { friend, counts: "3 картки", avatar: null, name: "Анна" }));
    expect(m).toContain('href="/u/ann"');
    expect(m).toContain('title="Анна, 3 картки"');
    expect(m).not.toMatch(/<a [^>]*title=/);
  });
});
