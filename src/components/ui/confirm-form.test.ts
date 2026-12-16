import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ConfirmForm } from "./confirm-form";

describe("ConfirmForm (SSR)", () => {
  const h = renderToStaticMarkup(
    // eslint-disable-next-line react/no-children-prop
    createElement(
      ConfirmForm,
      {
        action: "/x",
        className: "f",
        confirm: { title: "Видалити?", message: "Точно?", confirmLabel: "Так, видалити", danger: true },
        children: createElement("button", { type: "submit" }, "Видалити"),
      },
    ),
  );
  it("рендерить форму з дітьми", () => {
    expect(h).toContain("<form");
    expect(h).toContain(">Видалити</button>");
  });
  it("містить закритий dialog із текстами", () => {
    expect(h).toContain("<dialog");
    expect(h).not.toMatch(/<dialog[^>]*\sopen/);
    expect(h).toContain("Видалити?");
    expect(h).toContain("Точно?");
    expect(h).toContain("Так, видалити");
  });
});
