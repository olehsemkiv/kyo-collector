import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GroupSwitcher } from "@/components/stats/group-switcher";
import { AlbumPanel } from "./album-panel";
import { MemberChips } from "./member-chips";
import { TagChips } from "./tag-chips";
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
    expect(html(createElement(MemberChips, { chips: [], basePath: "/groups", groupId: "g", memberId: null, albumId: null, tagIds: [] }))).toBe("");
    const m = html(
      createElement(MemberChips, {
        chips: [{ id: "m1", name: "Karina", photo_path: null, have: 4 }],
        basePath: "/groups",
        groupId: "g",
        memberId: null,
        albumId: null,
        tagIds: [],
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
        tagIds: [],
      }),
    );
    expect(m).toContain('<span class="sr-only">, 4 картки</span>');
  });
});

describe("TagChips", () => {
  const T1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const T2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const LONG = "[The Prom Queens] DVD + KIT VIDEO + Blu-ray + ще дуже довга назва тегу до шістдесяти";
  // Обидва теги — основні, тож видимі одразу (інакше сховані за «Ще N тегів»).
  const base = { basePath: "/groups", groupId: "g", memberId: "m1", albumId: "none", systemIds: new Set([T1, T2]) };
  const chips = [
    { id: T1, name: "Tour", have: 3, dimmed: false },
    { id: T2, name: LONG, have: 0, dimmed: true },
  ];
  it("порожній список — нічого", () => {
    expect(html(createElement(TagChips, { ...base, chips: [], tagIds: [] }))).toBe("");
  });
  it("«Усі теги» першим і вибраний без тегів; лічильник із sr-only підписом", () => {
    const m = html(createElement(TagChips, { ...base, chips, tagIds: [] }));
    expect(m.indexOf("Усі теги")).toBeLessThan(m.indexOf("Tour"));
    expect(m.match(/aria-current="page"/g)).toHaveLength(1);
    expect(m).toContain('<span class="sr-only">, 3 картки</span>');
  });
  it("довга назва: truncate + title; приглушений тег; посилання зберігають member/album", () => {
    const m = html(createElement(TagChips, { ...base, chips, tagIds: [T1] }));
    expect(m).toContain("truncate");
    expect(m).toContain(`title="${LONG}"`);
    expect(m).toContain("opacity-50");
    expect(m).toContain(`href="/groups/g?member=m1&amp;album=none&amp;tag=${T1}&amp;tag=${T2}`);
    expect(m).not.toContain('aria-current="page"');
    expect(m).toContain(", вибрано");
    // клік по вибраному тегу прибирає його
    expect(m).toContain('href="/groups/g?member=m1&amp;album=none"');
  });
  it("не-основні теги сховані за кнопкою «Ще N тегів» (aria-expanded=false), без <details>", () => {
    const m = html(createElement(TagChips, { ...base, systemIds: new Set<string>(), chips, tagIds: [] }));
    expect(m).toContain("Ще 2 теги");
    expect(m).toContain('aria-expanded="false"');
    expect(m).not.toContain("<details");
    expect(m).not.toContain(">Tour<");
  });
});

describe("AlbumPanel: «Інше»", () => {
  const items = [
    { key: "none", album: null, have: 2, shipping: 1, dimmed: false },
    { key: "a1", album: { id: "a1", title: "Album", year: 2024, cover_path: null }, have: 5, shipping: 0, dimmed: false },
  ];
  it("«Інше» перед альбомом, без «Без альбому», з лічильником «в дорозі»", () => {
    const m = html(
      createElement(AlbumPanel, {
        items,
        basePath: "/groups",
        groupId: "g",
        memberId: null,
        selected: null,
        totalHave: 7,
        tagIds: [],
      }),
    );
    expect(m.indexOf("Інше")).toBeGreaterThan(-1);
    expect(m.indexOf("Інше")).toBeLessThan(m.indexOf("Album"));
    expect(m).not.toContain("Без альбому");
    expect(m).toContain("+1 в дорозі");
  });
});
