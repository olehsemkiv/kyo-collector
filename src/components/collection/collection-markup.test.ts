import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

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
const cat = {
  groups: [{ id: G, name: "Гурт" }],
  members: [{ id: M, name: "Учасниця" }],
  albums: [{ id: A, title: "Альбом", year: 2024 }],
  tags: [
    { id: T1, name: "Івент", is_system: true },
    { id: T2, name: "Мій", is_system: false },
  ],
};

describe("CollectionFilters (розмітка)", () => {
  const render = (filters: CollectionFilters, mode?: "collection" | "catalog") =>
    html(h(FiltersUi, { formKey: "k", basePath: "/cards", filters, mode, ...cat }));

  it("поля мають name; теги — checkbox name=tag з peer sr-only; label пов'язані", () => {
    const m = render(base({ groupId: G, tagIds: [T2], dup: true, q: "abc" }));
    for (const n of ["q", "group", "member", "album", "sort", "status"]) expect(m).toContain(`name="${n}"`);
    expect(m.match(/type="checkbox"[^>]*name="tag"|name="tag"[^>]*type="checkbox"/g)).toHaveLength(2);
    expect(m).toMatch(/<input[^>]*value="55555555[^>]*checked|<input[^>]*checked[^>]*value="55555555/);
    expect(m.match(/class="peer sr-only"/g)).toHaveLength(2);
    expect(m).toContain('name="dup"');
    for (const id of ["f-q", "f-group", "f-member", "f-album", "f-sort", "f-dup"]) expect(m).toContain(`id="${id}"`);
    for (const id of ["f-q", "f-group", "f-member", "f-album", "f-sort"]) expect(m).toContain(`for="${id}"`);
    expect(m).toContain('type="submit"');
    expect(m).toContain("Застосувати");
  });
  it("системні теги першими; hidden status зберігає таб", () => {
    const m = render(base({ status: "wishlist" }));
    expect(m.indexOf("Івент")).toBeLessThan(m.indexOf("Мій"));
    expect(m).toMatch(/type="hidden"[^>]*name="status"[^>]*value="wishlist"/);
  });
  it("у режимі каталогу немає dup і сортування qty", () => {
    const m = render(base(), "catalog");
    expect(m).not.toContain('name="dup"');
    expect(m).not.toContain('value="qty"');
    expect(render(base())).toContain('value="qty"');
  });
  it("member/album вимкнені без групи", () => {
    expect(render(base())).toMatch(/<select[^>]*id="f-member"[^>]*disabled=""/);
    expect(render(base())).toMatch(/<select[^>]*id="f-album"[^>]*disabled=""/);
    expect(render(base({ groupId: G }))).not.toMatch(/<select[^>]*id="f-member"[^>]*disabled=""/);
  });
  it("«Скинути фільтри» лише коли є що скидати", () => {
    expect(render(base())).not.toContain("Скинути фільтри");
    expect(render(base({ q: "x" }))).toContain("Скинути фільтри");
  });
});

describe("ActiveFilterChips", () => {
  const chips = (f: CollectionFilters) =>
    html(h(ActiveFilterChips, { basePath: "/cards", filters: f, ...cat, albums: cat.albums }));
  it("нічого без фільтрів", () => expect(chips(base())).toBe(""));
  it("кожен чип прибирає лише свій фільтр", () => {
    const m = chips(base({ groupId: G, tagIds: [T1, T2], q: "x", dup: true }));
    const hrefs = [...m.matchAll(/<a [^>]*href="([^"]+)"[^>]*aria-label="Прибрати фільтр: ([^"]+)"/g)];
    expect(hrefs.length + (m.match(/aria-label="Прибрати/g)?.length ?? 0)).toBeGreaterThan(0);
    const tagChip = m.match(/<a [^>]*href="([^"]*)"[^>]*>(?:(?!<\/a>)[\s\S])*Тег: Івент/);
    expect(tagChip).not.toBeNull();
    const q = new URL(tagChip![1].replace(/&amp;/g, "&"), "http://x").searchParams;
    expect(q.getAll("tag")).toEqual([T2]);
    expect(q.get("group")).toBe(G);
    expect(q.get("q")).toBe("x");
    expect(q.get("dup")).toBe("1");
  });
  it("«Скинути все» лише при 2+ чипах і зберігає статус", () => {
    expect(chips(base({ q: "x" }))).not.toContain("Скинути все");
    const m = chips(base({ q: "x", dup: true, status: "have" }));
    expect(m).toContain("Скинути все");
    expect(m).toMatch(/href="\/cards\?status=have"[^>]*>Скинути все/);
  });
});

describe("StatusTabs", () => {
  it("4 посилання, aria-current на активному, title на «Мої», href без status для owned", () => {
    const m = html(h(StatusTabs, { basePath: "/cards", filters: base({ status: "wishlist", q: "x", page: 3 }) }));
    expect(m.match(/<a /g)).toHaveLength(4);
    expect(m.match(/aria-current="page"/g)).toHaveLength(1);
    expect(m).toMatch(/aria-current="page"[^>]*href="\/cards\?q=x&amp;status=wishlist&amp;page=3"/);
    expect(m).toContain('href="/cards?q=x&amp;status=have"');
    expect(m).toContain('href="/cards?q=x"');
    expect(m).toContain('title="В наявності + в дорозі"');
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
