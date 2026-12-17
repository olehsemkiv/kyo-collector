import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

import type { FilterOptions } from "@/lib/collection/filter-options";
import { parseCollectionParams, type CollectionFilters } from "@/lib/collection/params";
import { ActiveFilterChips } from "./active-filter-chips";
import { CollectionFilters as FiltersUi } from "./collection-filters";
import { Pagination } from "./pagination";
import { StatusTabs } from "./status-tabs";

const html = (el: React.ReactElement) => renderToStaticMarkup(el);
const G = "11111111-1111-4111-8111-111111111111";
const M = "22222222-2222-4222-8222-222222222222";
const A = "33333333-3333-4333-8333-333333333333";
const T1 = "44444444-4444-4444-8444-444444444444";
const T2 = "55555555-5555-4555-8555-555555555555";

const base = (p: Partial<CollectionFilters> = {}): CollectionFilters => ({ ...parseCollectionParams({}), ...p });
const G2 = "66666666-6666-4666-8666-666666666666";
const M2 = "77777777-7777-4777-8777-777777777777";
const options: FilterOptions = {
  groups: [
    { value: G, label: "Гурт", kind: "group", imagePath: null },
    { value: G2, label: "Другий", kind: "group", imagePath: null },
  ],
  members: [
    { value: M, label: "Учасниця", groupId: G, imagePath: null },
    { value: M2, label: "Інша", groupId: G2, imagePath: null },
  ],
  albums: [{ value: A, label: "Альбом", description: "2024", groupId: G, imagePath: null }],
};
const cat = {
  options,
  tags: [
    { id: T1, name: "POB", is_system: true },
    { id: T2, name: "Мій", is_system: false },
  ],
};

describe("CollectionFilters (розмітка)", () => {
  const render = (filters: CollectionFilters, mode?: "collection" | "catalog") =>
    html(h(FiltersUi, { formKey: "k", basePath: "/cards", filters, mode, ...cat }));
  const trigger = (m: string, id: string) => m.match(new RegExp(`<button[^>]*id="${id}"[^>]*>`))![0];

  it("поля мають name; теги — checkbox name=tag з peer sr-only; label пов'язані", () => {
    const m = render(base({ groupIds: [G], tagIds: [T2], dup: true, q: "abc" }));
    for (const n of ["q", "group", "status"]) expect(m).toContain(`name="${n}"`);
    // лише основний тег фільтра (POB) — чипом; решта — у полі «Інші теги…» (hidden name=tag для вибраних)
    expect(m.match(/type="checkbox"[^>]*name="tag"|name="tag"[^>]*type="checkbox"/g)).toHaveLength(1);
    expect(m).toMatch(/<input type="hidden" name="tag" value="55555555/);
    expect(m.match(/class="peer sr-only"/g)).toHaveLength(1);
    expect(trigger(m, "f-tag-more")).toContain('role="combobox"');
    expect(m).toMatch(/id="f-tag-more"[^>]*>(<span[^>]*>)?Мій/);
    expect(m).toContain('name="dup"');
    for (const id of ["f-q", "f-group", "f-member", "f-album", "f-sort", "f-dup"]) expect(m).toContain(`id="${id}"`);
    for (const id of ["f-q", "f-group", "f-member", "f-album", "f-sort"]) expect(m).toContain(`for="${id}"`);
  });
  it("замість <select> — тригери-combobox з aria-labelledby на підпис", () => {
    const m = render(base());
    expect(m).not.toContain("<select");
    for (const id of ["group", "member", "album", "sort"]) {
      const t = trigger(m, `f-${id}`);
      expect(t).toContain('role="combobox"');
      expect(t).toContain(`aria-labelledby="f-${id}-label f-${id}"`);
      expect(m).toMatch(new RegExp(`<label[^>]*id="f-${id}-label"[^>]*for="f-${id}"|<label[^>]*for="f-${id}"[^>]*id="f-${id}-label"`));
    }
  });
  it("hidden group/member/album — по одному на значення", () => {
    const m = render(base({ groupIds: [G, G2], memberIds: [M], albumIds: [A] }));
    expect(m.match(/<input type="hidden" name="group"/g)).toHaveLength(2);
    expect(m.match(/<input type="hidden" name="member"/g)).toHaveLength(1);
    expect(m.match(/<input type="hidden" name="album"/g)).toHaveLength(1);
    expect(m).toContain("Гурт, Другий");
  });
  it("кнопки «Застосувати» немає, є іконка пошуку з aria-label", () => {
    const m = render(base());
    expect(m).not.toContain("Застосувати");
    expect(m).toMatch(/<button[^>]*type="submit"[^>]*aria-label="Шукати"|<button[^>]*aria-label="Шукати"[^>]*type="submit"/);
  });
  it("aside липке лише на md+ (мобільний не зачеплено)", () => {
    const m = render(base());
    const aside = m.match(/<aside[^>]*class="([^"]*)"/)![1];
    for (const c of ["md:sticky", "md:top-[1.875rem]", "md:self-start", "md:max-h-[calc(100dvh-3rem)]", "md:overflow-y-auto"]) {
      expect(aside.split(" ")).toContain(c);
    }
    expect(aside.split(" ")).not.toContain("sticky");
  });
  it("системні теги — чипами, решта — у полі; hidden status зберігає таб", () => {
    const m = render(base({ status: "wishlist" }));
    expect(m).toContain("POB");
    expect(m).toContain("Інші теги…");
    expect(m).not.toContain(`type="hidden" name="tag"`);
    expect(m).toMatch(/type="hidden"[^>]*name="status"[^>]*value="wishlist"/);
  });
  it("у режимі каталогу немає dup і сортування qty", () => {
    const m = render(base(), "catalog");
    expect(m).not.toContain('name="dup"');
    expect(m).not.toContain("Найбільше копій");
    expect(render(base())).toContain("Найбільше копій");
  });
  it("member/album вимкнені без гуртів, з гуртом — активні", () => {
    const none = render(base());
    expect(trigger(none, "f-member")).toContain('disabled=""');
    expect(trigger(none, "f-album")).toContain('disabled=""');
    expect(none).toContain("Спершу оберіть групу");
    const one = render(base({ groupIds: [G] }));
    expect(trigger(one, "f-member")).not.toContain('disabled=""');
    expect(trigger(one, "f-album")).not.toContain('disabled=""');
  });
  it("список учасниць — лише вибраних гуртів; при ≥ 2 гуртах розбитий на секції", () => {
    const one = render(base({ groupIds: [G] }));
    expect(one).toContain("Учасниця</span>");
    expect(one).not.toContain(">Інша<");
    expect(one).not.toContain('role="group"');
    const two = render(base({ groupIds: [G, G2] }));
    expect(two).toContain(">Інша<");
    expect(two).toContain('role="group"');
  });
  it("соло: учасниць немає -> тригер вимкнений з поясненням", () => {
    const solo: FilterOptions = {
      groups: [{ value: G, label: "Соло", kind: "solo", imagePath: null }],
      members: [],
      albums: [],
    };
    const m = html(h(FiltersUi, { formKey: "k", basePath: "/cards", filters: base({ groupIds: [G] }), ...cat, options: solo }));
    expect(trigger(m, "f-member")).toContain('disabled=""');
    expect(m).toContain("У соло-виконавців немає учасниць");
  });
  it("«Скинути фільтри» лише коли є що скидати", () => {
    expect(render(base())).not.toContain("Скинути фільтри");
    expect(render(base({ q: "x" }))).toContain("Скинути фільтри");
  });
});

describe("ActiveFilterChips", () => {
  const chips = (f: CollectionFilters) =>
    html(h(ActiveFilterChips, { basePath: "/cards", filters: f, ...cat }));
  const hrefOf = (m: string, text: string) => {
    const a = m.match(new RegExp(`<a [^>]*href="([^"]*)"[^>]*>(?:(?!</a>)[\\s\\S])*${text}`));
    expect(a, text).not.toBeNull();
    return new URL(a![1].replace(/&amp;/g, "&"), "http://x").searchParams;
  };
  it("нічого без фільтрів", () => expect(chips(base())).toBe(""));
  it("кожен чип прибирає лише свій фільтр", () => {
    const m = chips(base({ groupIds: [G], tagIds: [T1, T2], q: "x", dup: true }));
    expect(m.match(/aria-label="Прибрати/g)?.length).toBeGreaterThan(0);
    const q = hrefOf(m, "Тег: POB");
    expect(q.getAll("tag")).toEqual([T2]);
    expect(q.getAll("group")).toEqual([G]);
    expect(q.get("q")).toBe("x");
    expect(q.get("dup")).toBe("1");
  });
  it("чип на кожен гурт/учасницю/альбом; кілька group= у href", () => {
    const m = chips(base({ groupIds: [G, G2], memberIds: [M], albumIds: [A] }));
    for (const t of ["Група: Гурт", "Група: Другий", "Учасниця: Учасниця", "Альбом: Альбом"]) expect(m).toContain(t);
    expect(hrefOf(m, "Учасниця: Учасниця").getAll("group")).toEqual([G, G2].sort());
  });
  it("чип гурту прибирає і його учасниць та альбоми; чужі лишає", () => {
    const m = chips(base({ groupIds: [G, G2], memberIds: [M, M2], albumIds: [A] }));
    const q = hrefOf(m, "Група: Гурт");
    expect(q.getAll("group")).toEqual([G2]);
    expect(q.getAll("member")).toEqual([M2]);
    expect(q.getAll("album")).toEqual([]);
  });
  it("чип учасниці лишає гурт", () => {
    const m = chips(base({ groupIds: [G], memberIds: [M] }));
    const q = hrefOf(m, "Учасниця: Учасниця");
    expect(q.getAll("group")).toEqual([G]);
    expect(q.getAll("member")).toEqual([]);
  });
  it("«Скинути все» лише при 2+ чипах і зберігає статус", () => {
    expect(chips(base({ q: "x" }))).not.toContain("Скинути все");
    const m = chips(base({ q: "x", dup: true, status: "shipping" }));
    expect(m).toContain("Скинути все");
    expect(m).toMatch(/href="\/cards\?status=shipping"[^>]*>Скинути все/);
  });
});

describe("StatusTabs", () => {
  it("3 посилання (без «В наявності»), aria-current на активному, title на «Мої», href без status для owned", () => {
    const m = html(h(StatusTabs, { basePath: "/cards", filters: base({ status: "wishlist", q: "x", page: 3 }) }));
    expect(m.match(/<a /g)).toHaveLength(3);
    expect(m.match(/aria-current="page"/g)).toHaveLength(1);
    expect(m).toMatch(/aria-current="page"[^>]*href="\/cards\?q=x&amp;status=wishlist&amp;page=3"/);
    expect(m).not.toContain("status=have");
    expect(m).toContain('href="/cards?q=x&amp;status=shipping"');
    expect(m).toContain('href="/cards?q=x"');
    expect(m).toContain('title="Картки, що вже у вас на руках"');
    // перехід на інший таб скидає сторінку
    expect(m.match(/page=3/g)).toHaveLength(1);
  });
});

describe("Pagination", () => {
  const p = (page: number, total: number) =>
    html(h(Pagination, { basePath: "/cards", filters: base({ page, q: "x" }), total }));
  it("одна сторінка — нічого", () => expect(p(1, 48)).toBe(""));
  it("перша: попередня disabled, наступна — посилання з page=2", () => {
    const m = p(1, 100);
    expect(m).toMatch(/<span aria-hidden="true"[^>]*>(?:(?!<\/span>)[\s\S])*Попередня/);
    expect(m).not.toContain(`aria-disabled="`);
    expect(m).toContain('rel="next"');
    expect(m).toContain("page=2");
    expect(m).toContain("Сторінка 1 з 3");
  });
  it("остання: наступна disabled, попередня веде на page-1", () => {
    const m = p(3, 100);
    expect(m).toMatch(/<span aria-hidden="true"[^>]*>(?:(?!<\/span>)[\s\S])*Наступна/);
    expect(m).toContain("page=2");
    expect(m).not.toContain('rel="next"');
  });
  it("середня: попередня на page=1 без параметра page", () => {
    const m = p(2, 100);
    expect(m).toMatch(/rel="prev"[^>]*href="\/cards\?q=x"|href="\/cards\?q=x"[^>]*rel="prev"/);
  });
});
