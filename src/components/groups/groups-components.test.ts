import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GroupSwitcher } from "@/components/stats/group-switcher";
import { MemberChips } from "./member-chips";
import { PeopleSwitcher } from "./people-switcher";

const html = (el: React.ReactElement) => renderToStaticMarkup(el);

describe("PeopleSwitcher", () => {
  const options = [
    { id: "1", label: "Ви", count: 13, href: "/groups", active: true, name: "Олег", avatarUrl: null },
    { id: "2", label: "Bohdan", count: 5, countLabel: "5/10", href: "/u/b/groups", active: false, name: "Bohdan", avatarUrl: null },
  ];
  it("менше двох людей — нічого не рендерить", () => {
    expect(html(createElement(PeopleSwitcher, { options: options.slice(0, 1), label: "Чиї гурти" }))).toBe("");
  });
  it("nav з aria-label, aria-current лише на активній, лічильник і ініціали-аватар", () => {
    const m = html(createElement(PeopleSwitcher, { options, label: "Чиї гурти" }));
    expect(m).toContain('<nav aria-label="Чиї гурти"');
    expect(m.match(/aria-current="page"/g)).toHaveLength(1);
    expect(m).toContain(">13<");
    expect(m).toContain(">5/10<");
    expect(m).toContain("Bohdan");
  });
});

describe("GroupSwitcher", () => {
  const groups = [
    { id: "a", name: "Aespa", cards: 3, copies: 3 },
    { id: "b", name: "NewJeans", cards: 2, copies: 2 },
  ];
  it("PillTabs: «Усі групи» активна без вибору; aria-live повідомляє показане", () => {
    const m = html(createElement(GroupSwitcher, { basePath: "/", groups, activeGroupId: null, totalCards: 5 }));
    expect(m).toContain('aria-label="Група для діаграми"');
    expect(m).toContain("Показано: Усі групи");
    expect(m.match(/aria-current="page"/g)).toHaveLength(1);
    expect(m).toContain("Усі групи");
  });
  it("менше двох груп — нічого", () => {
    expect(html(createElement(GroupSwitcher, { basePath: "/", groups: groups.slice(0, 1), activeGroupId: null, totalCards: 3 }))).toBe("");
  });
});

describe("MemberChips", () => {
  it("порожній список — нічого; «Усі» вибрано без memberId", () => {
    expect(html(createElement(MemberChips, { chips: [], basePath: "/groups", groupId: "g", memberId: null, albumId: null }))).toBe("");
    const m = html(
      createElement(MemberChips, {
        chips: [{ id: "m1", name: "Karina", photo_path: null, have: 4 }],
        basePath: "/groups",
        groupId: "g",
        memberId: null,
        albumId: null,
      }),
    );
    expect(m).toContain('aria-label="Учасниці"');
    expect(m.match(/aria-current="page"/g)).toHaveLength(1);
    expect(m).toContain("Karina");
  });
});

describe("доступне ім'я лічильників", () => {
  it("PeopleSwitcher: sr-only «, 13 карток», візуальний лічильник aria-hidden", () => {
    const m = html(
      createElement(PeopleSwitcher, {
        options: [
          { id: "1", label: "Ви", count: 13, countAria: "13 карток", href: "/groups", active: true },
          { id: "2", label: "Bohdan", count: 5, countLabel: "5/10", countAria: "5 з 10", href: "/u/b", active: false },
        ],
        label: "Чиї гурти",
      }),
    );
    expect(m).toContain('<span class="sr-only">, 13 карток</span>');
    expect(m).toContain('<span class="sr-only">, 5 з 10</span>');
    expect(m).toMatch(/aria-hidden="true"[^>]*>13</);
  });
  it("GroupSwitcher: «Усі групи, 5 карток»", () => {
    const m = html(
      createElement(GroupSwitcher, {
        basePath: "/",
        groups: [
          { id: "a", name: "Aespa", cards: 3, copies: 3 },
          { id: "b", name: "NewJeans", cards: 2, copies: 2 },
        ],
        activeGroupId: null,
        totalCards: 5,
      }),
    );
    expect(m).toContain('<span class="sr-only">, 5 карток</span>');
    expect(m).toContain('<span class="sr-only">, 3 картки</span>');
  });
  it("MemberChips: «, 4 картки»", () => {
    const m = html(
      createElement(MemberChips, {
        chips: [{ id: "m1", name: "Karina", photo_path: null, have: 4 }],
        basePath: "/groups",
        groupId: "g",
        memberId: null,
        albumId: null,
      }),
    );
    expect(m).toContain('<span class="sr-only">, 4 картки</span>');
  });
});
