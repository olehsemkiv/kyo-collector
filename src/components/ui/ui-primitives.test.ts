import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Heart, Star } from "lucide-react";
import { describe, expect, it } from "vitest";
import { Badge } from "./badge";
import { Button, buttonClasses } from "./button";
import { CardGrid } from "./card-grid";
import { Chip } from "./chip";
import { EmptyState } from "./empty-state";
import { hintClasses, inputClasses, labelClasses, selectClasses } from "./form-controls";
import { IconTile } from "./icon-tile";
import { InlineAlert } from "./inline-alert";
import { PageHeader } from "./page-header";
import { Panel } from "./panel";
import { PhotoBadge } from "./photo-badge";
import { PillTabs } from "./pill-tabs";
import { Skeleton } from "./skeleton";
import { StatTile } from "./stat-tile";

const html = (el: React.ReactElement) => renderToStaticMarkup(el);

/** Інтерактивні елементи, вкладені один в одного (a в a, button в a тощо). */
function hasNestedInteractive(markup: string) {
  return /<(a|button)\b[^>]*>(?:(?!<\/(?:a|button)>)[\s\S])*<(a|button)\b/.test(markup);
}

describe("Button", () => {
  it("за замовчуванням type=button, варіанти й розміри мають різні класи", () => {
    const m = html(h(Button, null, "Зберегти"));
    expect(m).toContain('type="button"');
    expect(buttonClasses({ variant: "primary" })).not.toBe(buttonClasses({ variant: "danger" }));
    expect(buttonClasses({ size: "sm" })).toContain("h-8");
  });
  it("іконка прихована від читачів екрана", () => {
    expect(html(h(Button, { icon: Heart }, "X"))).toContain('aria-hidden="true"');
  });
  it("disabled передається", () => {
    expect(html(h(Button, { disabled: true }, "X"))).toContain("disabled");
  });
});

describe("PillTabs", () => {
  const items = [
    { href: "/a", label: "A", current: true, count: 3 },
    { href: "/b", label: "B", current: false },
  ];
  const m = html(h(PillTabs, { items, "aria-label": "Статус" }));
  it("nav з aria-label і aria-current лише на активній", () => {
    expect(m).toContain('<nav aria-label="Статус"');
    expect(m.match(/aria-current="page"/g)).toHaveLength(1);
    expect(m).toContain("3");
  });
  it("без вкладених інтерактивних елементів", () => {
    expect(hasNestedInteractive(m)).toBe(false);
  });
});

describe("Chip", () => {
  it("з href — посилання, aria-current для вибраного", () => {
    const m = html(h(Chip, { href: "/x", selected: true, removable: true, children: "Тег" }));
    expect(m).toContain("<a ");
    expect(m).not.toContain("aria-current");
    expect(hasNestedInteractive(m)).toBe(false);
    expect(html(h(Chip, { href: "/x", selected: true, children: "Тег" }))).toContain('aria-current="page"');
  });
  it("без href — кнопка з aria-pressed", () => {
    const m = html(h(Chip, { selected: false, children: "Тег" }));
    expect(m).toContain("<button");
    expect(m).toContain('aria-pressed="false"');
  });
});

describe("Panel", () => {
  it("рендерить заголовок h2 і посилання-дію", () => {
    const m = html(
      h(Panel, { title: "Вітрина", icon: Star, action: { href: "/all", label: "Усі" } }, "тіло"),
    );
    expect(m).toContain("<h2");
    expect(m).toContain('href="/all"');
    expect(m).toContain("тіло");
    expect(hasNestedInteractive(m)).toBe(false);
  });
  it("без заголовка не рендерить шапку", () => {
    expect(html(h(Panel, null, "x"))).not.toContain("<h2");
  });
});

describe("PageHeader", () => {
  it("має рівно один h1 і посилання назад", () => {
    const m = html(
      h(PageHeader, { icon: Star, title: "Колекція", description: "Опис", back: { href: "/", label: "Назад" } }),
    );
    expect(m.match(/<h1/g)).toHaveLength(1);
    expect(m).toContain('href="/"');
    expect(m).toContain("Опис");
  });
});

describe("Статусні елементи", () => {
  it("InlineAlert передає role", () => {
    expect(html(h(InlineAlert, { tone: "danger", role: "alert", children: "Помилка" }))).toContain('role="alert"');
    expect(html(h(InlineAlert, { children: "Інфо" }))).not.toContain("role=");
    expect(html(h(InlineAlert, { tone: "danger", children: "Помилка" }))).toContain('role="alert"');
    const ok = html(h(InlineAlert, { tone: "success", children: "Збережено" }));
    expect(ok).toContain('role="status"');
    expect(ok).toContain("text-have-ink");
  });
  it("Badge/PhotoBadge/IconTile ховають іконки від читачів екрана", () => {
    expect(html(h(Badge, { tone: "have", icon: Heart, children: "У колекції" }))).toContain('aria-hidden="true"');
    expect(html(h(PhotoBadge, { icon: Heart, tone: "wishlist" }, "Wishlist"))).toContain('aria-hidden="true"');
    expect(html(h(IconTile, { icon: Star }))).toContain('aria-hidden="true"');
  });
  it("EmptyState показує заголовок, опис і дію", () => {
    const m = html(h(EmptyState, { icon: Star, title: "Порожньо", description: "Опис", action: h("a", { href: "/add" }, "Додати") }));
    expect(m).toContain("Порожньо");
    expect(m).toContain("Опис");
    expect(m).toContain('href="/add"');
  });
  it("StatTile показує значення й підпис", () => {
    const m = html(h(StatTile, { icon: Star, value: 42, label: "Картки" }));
    expect(m).toContain("42");
    expect(m).toContain("Картки");
  });
  it("Skeleton прихований від читачів екрана й вимикає анімацію при reduced motion", () => {
    const m = html(h(Skeleton, { className: "h-4" }));
    expect(m).toContain('aria-hidden="true"');
    expect(m).toContain("motion-reduce:animate-none");
  });
});

describe("CardGrid", () => {
  it("ul у контейнері з container queries, до 6 колонок", () => {
    const m = html(h(CardGrid, { "aria-label": "Картки", children: h("li", null, "1") }));
    expect(m).toContain("@container");
    expect(m).toContain('aria-label="Картки"');
    expect(m).toContain("grid-cols-2");
    expect(m).toContain("@5xl:grid-cols-6");
  });
});

describe("form-controls", () => {
  it("класи полів на токенах, без сирих кольорів", () => {
    for (const c of [inputClasses, selectClasses, labelClasses, hintClasses]) {
      expect(c).not.toMatch(/zinc-|bg-white|text-white/);
    }
    expect(inputClasses).toContain("border-field-border");
  });
});

describe("PageHeader: переноси в описі", () => {
  it("whitespace-pre-line лише з preserveLineBreaks", async () => {
    const { PageHeader } = await import("./page-header");
    const { House } = await import("lucide-react");
    const base = { icon: House, title: "T", description: "a\nb" };
    expect(html(h(PageHeader, base))).not.toContain("whitespace-pre-line");
    expect(html(h(PageHeader, { ...base, preserveLineBreaks: true }))).toContain("whitespace-pre-line");
  });
});
