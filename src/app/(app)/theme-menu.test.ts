import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

import { SidebarThemeMenu } from "./theme-menu";

describe("SidebarThemeMenu (SSR)", () => {
  const m = renderToStaticMarkup(h(SidebarThemeMenu));
  it("рендерить усі три іконки, видимість — через CSS theme-on (без стрибка після гідратації)", () => {
    for (const v of ["system", "light", "dark"]) expect(m).toContain(`data-value="${v}"`);
    expect(m).toContain("theme-on:inline-flex");
    expect(m).toContain("hidden");
  });
  it("доступне ім'я містить поточну тему (sr-only варіанти), summary без статичного aria-label", () => {
    expect(m).toContain("Тема оформлення: Темна");
    expect(m).toContain("Тема оформлення: Світла");
    expect(m).toContain("Тема оформлення: Як у системі");
    expect(m).not.toMatch(/<summary[^>]*aria-label/);
  });
  it("radiogroup у поповері має іншу назву", () => {
    expect(m).toContain('aria-label="Вибір теми"');
  });
});
