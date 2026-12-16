import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/(app)/cards/collection-actions", () => ({ addToCollection: vi.fn() }));
vi.mock("@/lib/supabase/client", () => ({ createClient: vi.fn() }));

import { CatalogMatchesPanel } from "./catalog-matches-panel";
import type { CatalogMatchRow } from "./use-catalog-matches";
import type { CollectionStatus } from "@/lib/collection/status";

const row = (id: string, caption = id): CatalogMatchRow => ({
  id,
  caption,
  image_path: "x",
  created_at: "2026-01-01",
  group_name: "G",
  group_kind: "group",
  member_ids: [],
  member_names: null,
  album_title: null,
});

type M = Parameters<typeof CatalogMatchesPanel>[0]["matches"];
const render = (
  matches: Partial<M>,
  ordered: { likely: CatalogMatchRow[]; rest: CatalogMatchRow[] } = { likely: [], rest: [] },
  summary = "",
) =>
  renderToStaticMarkup(
    createElement(CatalogMatchesPanel, {
      matches: { state: "ready", rows: [], mine: {}, truncated: false, markAdded: vi.fn(), ...matches },
      ordered,
      summary,
    }),
  );

describe("CatalogMatchesPanel", () => {
  it("idle: підказка обрати гурт", () => {
    const html = render({ state: "idle" });
    expect(html).toContain("Уже є в каталозі");
    expect(html).toContain("Оберіть гурт, учасницю й альбом");
  });

  it("loading: скелетони й aria-busy", () => {
    const html = render({ state: "loading" });
    expect(html).toContain('aria-busy="true"');
    expect(html.match(/aspect-\[5\/7\]/g)).toHaveLength(6);
  });

  it("error: нетривожне повідомлення без role=alert", () => {
    const html = render({ state: "error" });
    expect(html).toContain("Не вдалося завантажити картки каталогу");
    expect(html).not.toContain('role="alert"');
  });

  it("ready з 0 карток", () => {
    expect(render({ state: "ready" })).toContain("Таких карток ще немає");
  });

  it("розділ «Ймовірно…» лише за наявності likely", () => {
    const a = row("a");
    const b = row("b");
    const withLikely = render({ rows: [a, b] }, { likely: [a], rest: [b] });
    expect(withLikely).toContain("Ймовірно, це та сама картка");
    expect(withLikely).toContain("Інші картки");
    expect(withLikely).toContain("ring-warning");
    const without = render({ rows: [a, b] }, { likely: [], rest: [a, b] });
    expect(without).not.toContain("Ймовірно, це та сама картка");
    expect(without).not.toContain("Інші картки");
    expect(without).not.toContain("ring-warning");
  });

  it("посилання відкриваються в новій вкладці; сітка 3 у ряд", () => {
    const html = render({ rows: [row("a")] }, { likely: [], rest: [row("a")] });
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener"');
    expect(html).toContain("grid-cols-3");
    expect(html).toContain("(відкриється в новій вкладці)");
  });

  it("є запис -> бейдж «У колекції», без «+»; без запису -> «+»", () => {
    const a = row("a", "Aaa");
    const b = row("b", "Bbb");
    const mine: Record<string, CollectionStatus> = { a: "have" };
    const html = render({ rows: [a, b], mine }, { likely: [], rest: [a, b] });
    expect(html).toContain("У колекції");
    expect(html).not.toContain('aria-label="Додати «Aaa» в колекцію"');
    expect(html).toContain('aria-label="Додати «Bbb» в колекцію"');
    expect(html.match(/aria-haspopup="menu"/g)).toHaveLength(1);
  });

  it("truncated -> підказка звузити вибір", () => {
    const html = render({ rows: [row("a")], truncated: true }, { likely: [], rest: [row("a")] });
    expect(html).toContain("оберіть учасницю й альбом, щоб звузити");
    expect(render({ rows: [row("a")] }, { likely: [], rest: [row("a")] })).not.toContain("щоб звузити");
  });

  it("підпис комбінації і aside з id для якоря", () => {
    const html = render({ state: "idle" }, undefined, "IVE · Gaeul");
    expect(html).toContain("IVE · Gaeul");
    expect(html).toContain('id="catalog-matches"');
    expect(html).toContain("xl:sticky");
  });

  it("немає <button> усередині <a>", () => {
    const html = render({ rows: [row("a")] }, { likely: [], rest: [row("a")] });
    for (const m of html.matchAll(/<a [\s\S]*?<\/a>/g)) expect(m[0]).not.toContain("<button");
  });

  it("без горизонтального скролу: sr-only усередині relative-підпису, скрол-контейнер ховає overflow-x", () => {
    const html = render({ rows: [row("a", "Дуже довгий підпис версії")] }, { likely: [], rest: [row("a", "Дуже довгий підпис версії")] });
    const p = /<p [^>]*class="([^"]*)"[^>]*>[^<]*<span class="sr-only"> \(відкриється в новій вкладці\)/.exec(html);
    expect(p?.[1]).toContain("relative");
    expect(html).toContain("overflow-x-hidden");
    expect(html).toContain("overflow-y-auto");
  });
});
