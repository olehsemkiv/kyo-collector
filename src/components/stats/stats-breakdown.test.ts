import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("./donut-loader", () => ({ LazyDonutChart: () => null }));
vi.mock("@/components/catalog-image", () => ({
  CatalogImage: ({
    path,
    fallbackLabel,
    className,
  }: {
    path: string | null;
    fallbackLabel?: string;
    className?: string;
  }) => h("i", { ...(path ? { "data-thumb": path } : {}), "data-label": fallbackLabel, className }),
}));

import { toSlices, type StatItem } from "@/lib/stats/slices";
import { StatsBreakdown } from "./stats-breakdown";

const it_ = (key: string, label: string, cards: number, extra: Partial<StatItem> = {}): StatItem => ({
  key,
  label,
  cards,
  copies: cards,
  kind: "item",
  ...extra,
});

function render(
  items: StatItem[],
  unitLabel: "альбомами" | "учасницями" | "групами" = "альбомами",
) {
  return renderToStaticMarkup(
    h(StatsBreakdown, {
      title: "T",
      slices: toSlices(items),
      items,
      total: { cards: items.reduce((s, i) => s + i.cards, 0), copies: items.reduce((s, i) => s + i.cards, 0) },
      showGroupColumn: false,
      unitLabel,
    }),
  );
}

const rows = (m: string) => [...m.matchAll(/<th scope="row"[\s\S]*?<\/th>/g)].map((x) => x[0]);

const items = [
  it_("a", "Album A", 5, { imagePath: "a.webp" }),
  it_("b", "Bravo", 3, { imagePath: null }),
  { key: "none", label: "Без альбому", cards: 1, copies: 1, kind: "none" } as StatItem,
];

describe("StatsBreakdown мініатюри", () => {
  it("зображення, літера-заглушка й іконка в рядках таблиці", () => {
    const [a, b, none] = rows(render(items));
    expect(a).toContain('data-thumb="a.webp"');
    expect(a).toContain("Album A");
    expect(b).not.toContain("data-thumb");
    expect(b).toContain('data-label="Bravo"');
    expect(none).toContain("<svg");
    expect(none).toContain('aria-hidden="true"');
  });
  it("форма: учасниці — rounded-full, альбоми — ні", () => {
    expect(rows(render(items, "учасницями"))[0]).toContain("rounded-full");
    expect(rows(render(items))[0]).not.toContain("rounded-full");
  });
  it("легенда мініатюр не містить", () => {
    const ol = /<ol[\s\S]*?<\/ol>/.exec(render(items))![0];
    expect(ol).not.toContain("data-thumb");
    expect(ol).not.toContain("<svg");
  });
});

describe("StatsBreakdown з percentBase (юніт-картки)", () => {
  it("відсотки в таблиці й легенді — від реальної кількості карток, центр = total", () => {
    const members = [it_("y", "Yuna", 6), it_("e", "Yeji", 5)];
    const html = renderToStaticMarkup(
      h(StatsBreakdown, {
        title: "T",
        slices: toSlices(members, undefined, 10),
        items: members,
        total: { cards: 10, copies: 10 },
        percentBase: 10,
        showGroupColumn: false,
        unitLabel: "учасницями",
      }),
    );
    expect(html).toContain("60%");
    expect(html).toContain("50%");
    expect(html).toContain("width:60%");
    expect(html).toContain("width:50%");
    expect(html).toContain("10 карток");
  });
});
