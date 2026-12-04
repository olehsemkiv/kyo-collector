import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./actions", () => ({
  renameGroup: vi.fn(),
  renameMember: vi.fn(),
  updateAlbum: vi.fn(),
  renameTag: vi.fn(),
  deleteGroup: vi.fn(),
  deleteMember: vi.fn(),
  deleteAlbum: vi.fn(),
  deleteTag: vi.fn(),
}));
vi.mock("./use-catalog-action", () => ({
  useCatalogAction: () => [{ status: "idle" }, vi.fn(), false],
}));
vi.mock("@/components/catalog-image", () => ({
  CatalogImage: () => createElement("img", { alt: "" }),
}));

import { ItemRow, type ItemKind } from "./item-row";

const render = (kind: ItemKind, canEdit: boolean) =>
  renderToStaticMarkup(
    createElement(ItemRow, {
      item: { id: "1", label: "Alpha" },
      kind,
      canEdit,
      confirmText: "Видалити?",
    }),
  );

describe("ItemRow: кнопка редагування", () => {
  for (const kind of ["group", "member", "album", "tag"] as const) {
    it(`${kind}: «Редагувати» з aria-label, без «Перейменувати»`, () => {
      const html = render(kind, true);
      expect(html).toContain("Редагувати");
      expect(html).toContain('aria-label="Редагувати «Alpha»"');
      expect(html).not.toContain("Перейменувати");
    });
  }

  it("без прав редагування кнопки немає", () => {
    const html = render("album", false);
    expect(html).not.toContain("Редагувати");
    expect(html).not.toContain("Перейменувати");
  });
});

describe("ItemRow: рік альбому", () => {
  const renderAlbum = (year: number | null) =>
    renderToStaticMarkup(
      createElement(ItemRow, {
        item: { id: "1", label: "Alpha", year },
        kind: "album",
        canEdit: true,
        confirmText: "Видалити?",
      }),
    );
  it("з роком показує його біля назви", () => {
    expect(renderAlbum(2022)).toContain("2022");
  });
  it("без року (немає дати) нічого не показує", () => {
    expect(renderAlbum(null)).not.toMatch(/\b(19|20)\d\d\b/);
  });
});
