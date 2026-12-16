import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

import type { FilterOptions } from "@/lib/collection/filter-options";
import { parseCollectionParams, type CollectionFilters } from "@/lib/collection/params";
import { ActiveFilterChips } from "./active-filter-chips";
import { CollectionFilters as FiltersUi } from "./collection-filters";

const G = "11111111-1111-4111-8111-111111111111";
const G2 = "66666666-6666-4666-8666-666666666666";
const A = "33333333-3333-4333-8333-333333333333";
const base = (p: Partial<CollectionFilters> = {}): CollectionFilters => ({ ...parseCollectionParams({}), ...p });
const options: FilterOptions = {
  groups: [
    { value: G, label: "Гурт", kind: "group", imagePath: null },
    { value: G2, label: "Другий", kind: "group", imagePath: null },
  ],
  members: [],
  albums: [
    { value: `none:${G}`, label: "Інше", description: "без альбому", groupId: G, imagePath: null, kind: "none" },
    { value: A, label: "Альбом", description: "2024", groupId: G, imagePath: null },
  ],
};

describe("«Інше» у фільтрі «Альбом» (розмітка)", () => {
  it("hidden album none:<gid> і підсумок у тригері", () => {
    const m = renderToStaticMarkup(
      h(FiltersUi, {
        formKey: "k",
        basePath: "/cards",
        filters: base({ groupIds: [G], noAlbumGroupIds: [G] }),
        options,
        tags: [],
      }),
    );
    expect(m).toContain(`<input type="hidden" name="album" value="none:${G}"`);
    expect(m).toContain("Інше");
  });

  it("чип «Альбом: Інше», з назвою гурту при ≥2 гуртах", () => {
    const one = renderToStaticMarkup(
      h(ActiveFilterChips, { basePath: "/cards", filters: base({ groupIds: [G], noAlbumGroupIds: [G] }), options, tags: [] }),
    );
    expect(one).toContain("Альбом: Інше");
    expect(one).not.toContain("Інше ·");
    const two = renderToStaticMarkup(
      h(ActiveFilterChips, { basePath: "/cards", filters: base({ groupIds: [G, G2], noAlbumGroupIds: [G] }), options, tags: [] }),
    );
    expect(two).toContain("Альбом: Інше · Гурт");
  });
});
