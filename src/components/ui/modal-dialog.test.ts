import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ModalDialog } from "./modal-dialog";

const render = (props: Partial<Parameters<typeof ModalDialog>[0]> = {}) =>
  renderToStaticMarkup(
      h(ModalDialog, { onClose: vi.fn(), titleId: "t1", descriptionId: "d1", children: h("h2", { id: "t1" }, "Заголовок"), ...props }),
  );

describe("ModalDialog (SSR)", () => {
  it("<dialog> з aria-labelledby/-describedby і вмістом; не відкритий на сервері", () => {
    const m = render();
    expect(m).toContain("<dialog");
    expect(m).toContain('aria-labelledby="t1"');
    expect(m).toContain('aria-describedby="d1"');
    expect(m).toContain("Заголовок");
    expect(m).not.toMatch(/<dialog[^>]*\sopen/);
  });
  it("розмір sm / md", () => {
    expect(render({ size: "sm" })).toContain("28rem");
    expect(render()).toContain("32rem");
  });
});
