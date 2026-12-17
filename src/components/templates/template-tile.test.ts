import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/app/(app)/templates/save-actions", () => ({
  addTemplateToMine: vi.fn(),
  removeTemplateFromMine: vi.fn(),
}));
vi.mock("@/components/card-image", () => ({
  CardImage: () => createElement("img", { alt: "" }),
}));
vi.mock("@/components/avatar", () => ({
  Avatar: () => createElement("span", null, "av"),
}));

import { TemplateTile } from "./template-tile";
import { SAVE_LABELS } from "@/lib/templates/save-state";
import type { TemplateSummary } from "@/lib/types/template";

const T: TemplateSummary = {
  id: "11111111-1111-4111-8111-111111111111",
  title: "Мій темплейт",
  description: null,
  created_by: "author",
  created_at: "2026-01-01",
  updated_at: "2026-01-01",
  author_username: "au",
  author_display_name: "Автор",
  author_avatar_url: null,
  sections: 2,
  total: 5,
  have: 2,
  shipping: 1,
  cover_paths: ["a"],
  owner_saved_at: null,
  saves_count: 0,
  viewer_is_author: false,
  viewer_saved: false,
  kind: "manual",
  rule_group_id: null,
  rule_group_name: null,
  rule_missing: false,
};

const render = (over: Partial<TemplateSummary> = {}, props: { showProgress?: boolean; viewerId?: string } = {}) =>
  renderToStaticMarkup(
    createElement(TemplateTile, {
      template: { ...T, ...over },
      viewHref: "/templates",
      viewerId: props.viewerId ?? "viewer",
      ...(props.showProgress === undefined ? {} : { showProgress: props.showProgress }),
    }),
  );

describe("TemplateTile", () => {
  it("showProgress=false: без прогресу, але з назвою, лічильником і автором", () => {
    const html = render({}, { showProgress: false });
    expect(html).not.toContain('role="progressbar"');
    expect(html).not.toContain(" %");
    expect(html).not.toContain("в дорозі");
    expect(html).toContain("Мій темплейт");
    expect(html).toContain("2 розділи · 5 карток");
    expect(html).toContain("Автор");
  });

  it("типово прогрес показано", () => {
    expect(render()).toContain('role="progressbar"');
  });

  it("автор: «Ваш» і «Редагувати»", () => {
    const html = render({ viewer_is_author: true, created_by: "viewer" });
    expect(html).toContain(SAVE_LABELS.author);
    expect(html).toContain(`href="/templates/${T.id}/edit"`);
    expect(html).toContain("Редагувати");
  });

  it("не автор: «Додати до моїх»", () => {
    expect(render()).toContain(SAVE_LABELS.add);
  });

  it("звичайний темплейт без бейджа «Динамічний»", () => {
    expect(render()).not.toContain("Динамічний");
  });

  it("динамічний: бейдж, гурт, розділи й картки; автору — «Редагувати»", () => {
    const html = render({
      kind: "dynamic",
      rule_group_id: "g1",
      rule_group_name: "IVE",
      sections: 3,
      total: 57,
      viewer_is_author: true,
      created_by: "viewer",
    });
    expect(html).toContain("Динамічний");
    expect(html).toContain("IVE · 3 розділи · 57 карток");
    expect(html).toContain(`href="/templates/${T.id}/edit"`);
  });

  it("динамічний із видаленим гуртом: «Гурт видалено»", () => {
    const html = render({ kind: "dynamic", rule_group_id: "g1", rule_group_name: null, rule_missing: true });
    expect(html).toContain("Гурт видалено");
    expect(html).toContain("Динамічний");
  });
});

describe("TemplatesGridView: прогрес лише для scope mine", () => {
  it("передає showProgress={scope === \"mine\"} у TemplateTile", async () => {
    const { readFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const src = readFileSync(join(__dirname, "templates-grid-view.tsx"), "utf8");
    expect(src).toMatch(/showProgress=\{scope === "mine"\}/);
  });
});
