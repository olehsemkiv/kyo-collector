import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("./actions", () => ({
  createAlbum: vi.fn(),
  createMember: vi.fn(),
  deleteAlbum: vi.fn(),
  deleteGroup: vi.fn(),
  deleteMember: vi.fn(),
  deleteTag: vi.fn(),
  renameGroup: vi.fn(),
  renameMember: vi.fn(),
  renameTag: vi.fn(),
  updateAlbum: vi.fn(),
  setGroupKind: vi.fn(),
}));
vi.mock("./use-catalog-action", () => ({
  useCatalogAction: () => [{ status: "idle" }, vi.fn(), false],
}));
vi.mock("./image-uploader", () => ({
  ImageUploader: (p: { kind: string }) => h("div", { "data-uploader": p.kind }),
}));
vi.mock("@/components/catalog-image", () => ({
  CatalogImage: () => h("img", { alt: "" }),
}));

import { AddTile } from "./add-tile";
import { CatalogTile } from "./catalog-tile";
import { ItemEditDialog } from "./item-edit-dialog";
import { TagCloud } from "./tag-cloud";

const html = (el: React.ReactElement) => renderToStaticMarkup(el);
const U = "11111111-1111-4111-8111-111111111111";
const G = "22222222-2222-4222-8222-222222222222";

describe("CatalogTile", () => {
  const tile = (canEdit: boolean, extra: Record<string, unknown> = {}) =>
    html(
      h(CatalogTile, {
        kind: "member",
        item: { id: "m1", label: "Gaeul" },
        imagePath: null,
        canEdit,
        userId: U,
        confirmText: "Видалити?",
        ...extra,
      }),
    );

  it("своя плитка — button з aria-label і aria-haspopup=dialog", () => {
    const m = tile(true);
    expect(m).toContain("<button");
    expect(m).toContain('aria-label="Редагувати «Gaeul»"');
    expect(m).toContain('aria-haspopup="dialog"');
  });
  it("чужа плитка — без кнопки, з підказкою «лише автор»", () => {
    const m = tile(false);
    expect(m).not.toContain("<button");
    expect(m).toContain("Змінювати може лише автор");
    expect(m).toContain("Gaeul");
  });
  it("альбом: рік під назвою, кольорова смужка через style (без сирих кольорів у класах)", () => {
    const m = tile(false, { kind: "album", item: { id: "a1", label: "Eleven" }, caption: "2021", colorBar: "#336699" });
    expect(m).toContain("2021");
    expect(m).toContain("background-color:#336699");
  });
  it("модалка змонтована лише коли відкрита (за замовчуванням <dialog> немає)", () => {
    expect(tile(true)).not.toContain("<dialog");
  });
});

describe("AddTile", () => {
  it("кнопка «+» з підписом, без діалогу до кліку", () => {
    const m = html(h(AddTile, { kind: "album", groupId: G, userId: U, label: "Додати альбом" }));
    expect(m).toContain("<button");
    expect(m).toContain("Додати альбом");
    expect(m).not.toContain("<dialog");
  });
});

describe("ItemEditDialog", () => {
  const edit = (kind: "group" | "member" | "album" | "tag", extra: Record<string, unknown> = {}) =>
    html(
      h(ItemEditDialog, {
        mode: "edit",
        kind,
        item: { id: "x1", label: "Alpha", releaseDate: "2024-05-01" },
        userId: U,
        confirmText: "Видалити «Alpha»?",
        onClose: vi.fn(),
        ...extra,
      } as React.ComponentProps<typeof ItemEditDialog>),
    );

  it("альбом: діалог з aria-labelledby, поля id/title/releaseDate, видалення, uploader", () => {
    const m = edit("album", { photo: { kind: "album", id: "x1", path: null, canUpload: true } });
    expect(m).toContain("<dialog");
    const title = /aria-labelledby="([^"]+)"/.exec(m)![1];
    expect(m).toContain(`id="${title}"`);
    expect(m).toContain('name="id" value="x1"');
    expect(m).toContain('name="title"');
    expect(m).toContain('name="releaseDate"');
    expect(m).toContain('value="2024-05-01"');
    expect(m).toContain('aria-label="Видалити «Alpha»"');
    expect(m).toContain('data-uploader="album"');
  });
  it("учасниця: name=name без дати; тег: без фото й uploader", () => {
    const member = edit("member", { photo: { kind: "member", id: "x1", path: null, canUpload: true } });
    expect(member).toContain('name="name"');
    expect(member).not.toContain('name="releaseDate"');
    const tag = edit("tag");
    expect(tag).not.toContain("data-uploader");
    expect(tag).toContain('name="name"');
  });
  it("чуже фото: замість uploader — підказка", () => {
    const m = edit("member", { photo: { kind: "member", id: "x1", path: null, canUpload: false } });
    expect(m).not.toContain("data-uploader");
    expect(m).toContain("лише автор");
  });
  it("гурт: фото гурту й перемикач типу", () => {
    const m = edit("group", { photo: { kind: "group", id: "x1", path: null, canUpload: true }, groupKind: "group" });
    expect(m).toContain('data-uploader="group"');
    expect(m).toContain("Зробити соло");
  });
  it("створення: hidden groupId, кнопка «Додати», без видалення й uploader", () => {
    const m = html(
      h(ItemEditDialog, { mode: "create", kind: "album", groupId: G, userId: U, onClose: vi.fn() }),
    );
    expect(m).toContain(`name="groupId" value="${G}"`);
    expect(m).toContain("Новий альбом");
    expect(m).toContain(">Додати<");
    expect(m).not.toContain("Видалити");
    expect(m).not.toContain("data-uploader");
  });
});

describe("TagCloud", () => {
  const tags = [
    { id: "t1", name: "POB", is_system: true, created_by: null },
    { id: "t2", name: "Мій", is_system: false, created_by: U },
    { id: "t3", name: "Чужий", is_system: false, created_by: "other" },
  ];
  it("системний — з позначкою, без кнопки; свій — кнопка; чужий — статичний", () => {
    const m = html(h(TagCloud, { tags, userId: U }));
    expect(m).toContain("системний");
    expect(m.match(/<button/g)).toHaveLength(1);
    expect(m).toContain('aria-label="Редагувати «Мій»"');
    expect(m).toContain("Чужий");
  });
});
