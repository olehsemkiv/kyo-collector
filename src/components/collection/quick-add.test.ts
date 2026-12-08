import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/(app)/cards/collection-actions", () => ({ addToCollection: vi.fn() }));

import { QuickAdd } from "./quick-add";
import { STATUS_LABELS } from "@/lib/collection/status";

const html = renderToStaticMarkup(createElement(QuickAdd, { cardId: "c1", caption: "Cap" }));

describe("QuickAdd: розмітка", () => {
  it("кругла кнопка «+» з доступним іменем і меню", () => {
    expect(html).toContain('aria-label="Додати «Cap» в колекцію"');
    expect(html).toContain('aria-haspopup="menu"');
    expect(html).toContain("size-11");
    expect(html).toContain("right-1 top-1");
  });

  it("без нативного select, кнопки «Додати» і посилань", () => {
    expect(html).not.toContain("<select");
    expect(html).not.toContain(">Додати<");
    expect(html).not.toContain("<a ");
  });

  it("меню: три статуси в порядку have -> shipping -> wishlist", () => {
    const i = [STATUS_LABELS.have, STATUS_LABELS.shipping, STATUS_LABELS.wishlist].map((l) => html.indexOf(l));
    expect(i.every((x) => x > 0)).toBe(true);
    expect([...i].sort((a, b) => a - b)).toEqual(i);
    expect(html).toContain('aria-label="Статус для «Cap»"');
  });
});
