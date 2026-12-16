import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DragDropProvider } from "@dnd-kit/react";
import { describe, expect, it, vi } from "vitest";
import { SectionEditor } from "./section-editor";
import type { EditorSection, PickedCard } from "@/lib/templates/editor-state";

const card = (id: string): PickedCard => ({
  id,
  caption: `Ver ${id}`,
  image_path: "x",
  member_ids: [],
  member_names: null,
});

const render = (cards: PickedCard[]) => {
  const section: EditorSection = { key: "s1", title: "Розділ A", albumId: null, cards };
  return renderToStaticMarkup(
    // eslint-disable-next-line react/no-children-prop
    createElement(DragDropProvider, {
      children: createElement(SectionEditor, {
        section,
        index: 0,
        count: 1,
        totalCards: cards.length,
        elsewhere: new Map(),
        groups: [],
        members: [],
        albums: [],
        autoFocus: false,
        fillNote: null,
        titleMissing: false,
        onRename: vi.fn(),
        onMove: vi.fn(),
        onRemove: vi.fn(),
        onFill: vi.fn(),
        onToggleCard: vi.fn(),
        onRemoveCard: vi.fn(),
      }),
    }),
  );
};

describe("SectionEditor (SSR)", () => {
  const html = render([card("1"), card("2")]);
  it("без стрілок переміщення картки", () => {
    expect(html).not.toContain("ліворуч");
    expect(html).not.toContain("праворуч");
  });
  it("кнопка «Прибрати» лишилась, сітка dense", () => {
    expect(html).toContain("Прибрати «Ver 1» з розділу");
    expect(html).toContain("@6xl:grid-cols-9");
    expect(html).toContain("позиція 2 з 2");
  });
  it("порожній розділ — зона скидання", () => {
    expect(render([])).toContain("перетягніть сюди");
  });
});
