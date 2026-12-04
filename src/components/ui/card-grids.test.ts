import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CardGrid } from "./card-grid";

const root = process.cwd();
const read = (p: string) => readFileSync(join(root, p), "utf8");

describe("CardGrid: 6 колонок", () => {
  it("container queries: 2 -> 3 -> 4 -> 5 -> 6", () => {
    const html = renderToStaticMarkup(createElement(CardGrid, null, createElement("li", null, "x")));
    expect(html).toContain("@container");
    for (const c of ["grid-cols-2", "@sm:grid-cols-3", "@xl:grid-cols-4", "@2xl:grid-cols-5", "@5xl:grid-cols-6"]) {
      expect(html).toContain(c);
    }
  });

  it("density: full — 6 від @5xl, aside — 6 від @3xl", () => {
    const full = renderToStaticMarkup(createElement(CardGrid, null, createElement("li", null, "x")));
    const aside = renderToStaticMarkup(createElement(CardGrid, { density: "aside" } as never, createElement("li", null, "x")));
    expect(full).toContain("@5xl:grid-cols-6");
    expect(full).not.toContain("@3xl:grid-cols-6");
    expect(aside).toContain("@3xl:grid-cols-6");
    expect(aside).not.toContain("@5xl:grid-cols-6");
  });

  it("сторінки з бічною панеллю використовують aside", () => {
    expect(read("src/components/collection/collection-view.tsx")).toMatch(/<CollectionGrid\s+aside/);
    expect(read("src/components/groups/album-section.tsx")).toMatch(/<CollectionGrid\s+aside/);
    expect(read("src/components/collection/collection-skeleton.tsx")).toContain('density="aside"');
  });

  it("усі сітки карток і гурти йдуть через CardGrid", () => {
    for (const f of [
      "src/components/collection/collection-grid.tsx",
      "src/components/collection/collection-skeleton.tsx",
      "src/components/groups/my-groups-view.tsx",
      "src/components/groups/groups-skeleton.tsx",
      "src/components/templates/template-section.tsx",
    ]) {
      expect(read(f), f).toContain("<CardGrid");
    }
    // CollectionGrid обслуговує колекцію, каталог, останні та біндер; вітрина — власна сцена
    for (const f of [
      "src/components/collection/collection-view.tsx",
      "src/components/stats/profile-view.tsx",
      "src/components/groups/album-section.tsx",
    ]) {
      expect(read(f), f).toContain("<CollectionGrid");
    }
    expect(read("src/components/stats/showcase-section.tsx")).toContain("ShowcaseStage");
    expect(read("src/components/stats/showcase-section.tsx")).not.toContain("<CollectionGrid");
    expect(read("src/components/stats/stats-skeleton.tsx")).toContain("CardGridSkeleton");
    expect(read("src/components/groups/groups-skeleton.tsx")).toContain("CardGridSkeleton");
  });

  it("власних сіток карток у цих файлах не лишилось", () => {
    for (const f of [
      "src/components/collection/collection-grid.tsx",
      "src/components/collection/collection-skeleton.tsx",
      "src/components/groups/album-section.tsx",
      "src/components/groups/my-groups-view.tsx",
      "src/components/groups/groups-skeleton.tsx",
      "src/components/stats/stats-skeleton.tsx",
      "src/components/templates/template-section.tsx",
    ]) {
      expect(read(f), f).not.toMatch(/grid-cols-\[repeat\(auto-fill|sm:grid-cols-3|lg:grid-cols-4|xl:grid-cols-[45]/);
    }
  });

  it("контент у layout не вужчий за 88rem", () => {
    expect(read("src/app/(app)/layout.tsx")).toContain("max-w-[88rem]");
  });
});
