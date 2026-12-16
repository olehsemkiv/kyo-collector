import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./actions", () => ({
  createGroup: vi.fn(),
  createMember: vi.fn(),
  createAlbum: vi.fn(),
  createTag: vi.fn(),
}));
vi.mock("./use-catalog-action", () => ({
  useCatalogAction: () => [{ status: "idle" }, vi.fn(), false],
}));

import { CreateForm, type CreateKind } from "./create-form";

const render = (kind: CreateKind) =>
  renderToStaticMarkup(createElement(CreateForm, { kind, groupId: "g1" }));

describe("CreateForm: альбом", () => {
  const html = render("album");
  it("немає поля року", () => {
    expect(html).not.toContain('name="year"');
    expect(html).not.toContain("Рік");
  });
  it("дата необов'язкова", () => {
    const m = /<input[^>]*name="releaseDate"[^>]*>/.exec(html);
    expect(m).not.toBeNull();
    expect(m![0]).toContain('type="date"');
    expect(m![0]).not.toContain("required");
    expect(html).toContain("Дата релізу (необов’язково)");
  });
  it("нова підказка замість старої", () => {
    expect(html).toContain("з неї беруться рік і порядок альбомів");
    expect(html).not.toContain("Можна вказати лише рік");
  });
});

describe("CreateForm: інші види", () => {
  for (const kind of ["group", "member", "tag"] as const) {
    it(`${kind}: поля дати немає`, () => {
      expect(render(kind)).not.toContain("releaseDate");
    });
  }
});

describe("CreateForm: гурт", () => {
  const html = render("group");
  it("перемикач типу: radio name=kind, group за замовчуванням", () => {
    expect(html.match(/<input[^>]*type="radio"[^>]*name="kind"/g)).toHaveLength(2);
    expect(/<input[^>]*value="group"[^>]*checked=""|<input[^>]*checked=""[^>]*value="group"/.test(html)).toBe(true);
    expect(html).toContain('value="solo"');
    expect(html).toContain(">Соло<");
  });
  it("поле й кнопка в одному рядку", () => {
    expect(html).toContain("flex-nowrap");
  });
  for (const kind of ["member", "album", "tag"] as const) {
    it(`${kind}: без перемикача типу`, () => {
      expect(render(kind)).not.toContain('type="radio"');
    });
  }
});
