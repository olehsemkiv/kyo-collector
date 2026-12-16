import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "./confirm-dialog";

const render = (props: Partial<Parameters<typeof ConfirmDialog>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(ConfirmDialog, {
      open: false,
      title: "Видалити?",
      message: "Рядок 1\nРядок 2",
      confirmLabel: "Видалити",
      onConfirm: vi.fn(),
      onCancel: vi.fn(),
      ...props,
    }),
  );

describe("ConfirmDialog (SSR)", () => {
  it("рендерить dialog з aria і підписами", () => {
    const h = render();
    expect(h).toContain("<dialog");
    const title = /aria-labelledby="([^"]+)"/.exec(h)?.[1];
    const msg = /aria-describedby="([^"]+)"/.exec(h)?.[1];
    expect(title).toBeTruthy();
    expect(msg).toBeTruthy();
    expect(title).not.toBe("confirm-title");
    expect(h).toContain(`id="${title}"`);
    expect(h).toContain(`id="${msg}"`);
    expect(h).toContain("Видалити?");
    expect(h).toContain("Скасувати");
  });
  it("не відкритий на сервері (атрибут open відсутній)", () => {
    expect(render({ open: true })).not.toMatch(/<dialog[^>]*\sopen/);
  });
  it("danger -> кнопка danger; інакше primary (акцент)", () => {
    expect(render({ danger: true })).toContain("bg-danger-soft");
    const accentFill = /(?<![\w:-])bg-accent(?![\w-])/;
    expect(render({ danger: true })).not.toMatch(accentFill);
    expect(render()).toMatch(accentFill);
    expect(render()).not.toContain("bg-danger-soft");
  });
  it("busy -> обидві кнопки disabled і текст «Зачекайте…»", () => {
    const h = render({ busy: true });
    expect(h).toContain("Зачекайте…");
    expect(h.match(/disabled=""/g)).toHaveLength(2);
    expect(h).not.toContain(">Видалити</button>");
  });
  it("кастомний cancelLabel", () => {
    expect(render({ cancelLabel: "Ні" })).toContain(">Ні<");
  });
});
