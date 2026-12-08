import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Check, Heart, Plus } from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import { ActionMenu } from "./action-menu";

const render = (over: Partial<Omit<Parameters<typeof ActionMenu>[0], "children">> = {}) =>
  renderToStaticMarkup(
    createElement(
      ActionMenu,
      {
        id: "m1",
        label: "Додати",
        menuLabel: "Статус",
        heading: "Додати як",
        align: "end",
        items: [
          { key: "a", label: "Перший", icon: Check, iconClassName: "text-have-ink", onSelect: vi.fn() },
          { key: "b", label: "Другий", icon: Heart, onSelect: vi.fn() },
        ],
        ...over,
      } as Parameters<typeof ActionMenu>[0],
      createElement(Plus),
    ),
  );

describe("ActionMenu: розмітка", () => {
  it("тригер: button type=button з aria-haspopup, aria-expanded=false, aria-controls", () => {
    const html = render();
    const trigger = html.slice(0, html.indexOf("</button>"));
    expect(trigger).toContain('type="button"');
    expect(trigger).toContain('aria-haspopup="menu"');
    expect(trigger).toContain('aria-expanded="false"');
    expect(trigger).toContain('aria-controls="m1-menu"');
    expect(trigger).toContain('aria-label="Додати"');
  });

  it("панель: popover=auto, role=menu, id з aria-controls", () => {
    const html = render();
    expect(html).toContain('id="m1-menu"');
    expect(html).toContain('popover="auto"');
    expect(html).toContain('role="menu"');
    expect(html).toContain('aria-label="Статус"');
    expect(html).toContain("Додати як");
  });

  it("пункти: role=menuitem, type=button, у заданому порядку, один tabindex=0", () => {
    const html = render();
    expect(html.match(/role="menuitem"/g)).toHaveLength(2);
    expect(html.indexOf("Перший")).toBeLessThan(html.indexOf("Другий"));
    expect(html.match(/tabindex="0"/g)).toHaveLength(1);
    expect(html.match(/tabindex="-1"/g)).toHaveLength(1);
    expect(html).toContain("text-have-ink");
  });

  it("disabled -> aria-disabled", () => {
    expect(render({ disabled: true })).toContain('aria-disabled="true"');
    expect(render()).not.toContain("aria-disabled");
  });
});
