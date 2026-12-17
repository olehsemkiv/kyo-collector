import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/card-image", () => ({
  CardImage: ({ alt }: { alt: string }) => createElement("img", { alt }),
}));
vi.mock("@/app/(app)/templates/dynamic-actions", () => ({ freezeTemplate: vi.fn() }));

import { DynamicPreview, previewBreakdown } from "./dynamic-preview";
import { FreezeTemplateButton } from "./freeze-template-button";
import { RuleChips, RuleWarningAlert } from "./rule-chips";
import type { RuleItem } from "@/lib/types/template";

const item = (n: number, album: string | null): RuleItem => ({
  card_id: `c${n}`,
  caption: `Картка ${n}`,
  image_path: "p",
  group_id: "g",
  group_name: "IVE",
  group_kind: "group",
  member_id: null,
  member_name: null,
  album_id: album,
  album_title: album,
  status: null,
  member_ids: [],
  member_names: null,
  album_year: null,
  album_release_date: null,
  album_cover_path: null,
  matched_total: 3,
});

describe("RuleChips", () => {
  it("чипи з тонами: виключення й видалене мають власні класи", () => {
    const html = renderToStaticMarkup(
      createElement(RuleChips, {
        chips: [
          { label: "IVE", tone: "include" },
          { label: "без JP", tone: "exclude" },
          { label: "тег (видалено)", tone: "missing" },
        ],
      }),
    );
    expect(html).toContain("IVE");
    expect(html).toContain("без JP");
    expect(html).toContain("danger");
    expect(html).toContain("warning");
  });
  it("порожній список — нічого", () => {
    expect(renderToStaticMarkup(createElement(RuleChips, { chips: [] }))).toBe("");
  });
});

describe("RuleWarningAlert", () => {
  const warnings = { groupMissing: false, missing: [{ kind: "tag" as const, role: "exclude" as const, id: "x" }] };
  it("автору — посилання «Змінити правило»", () => {
    const html = renderToStaticMarkup(createElement(RuleWarningAlert, { warnings, templateId: "t1", isAuthor: true }));
    expect(html).toContain("видалене з каталогу: тег");
    expect(html).toContain('href="/templates/t1/edit"');
    expect(html).toContain("Змінити правило");
  });
  it("іншим — «Автор має оновити правило»", () => {
    const html = renderToStaticMarkup(createElement(RuleWarningAlert, { warnings, templateId: "t1", isAuthor: false }));
    expect(html).toContain("Автор має оновити правило");
    expect(html).not.toContain("/edit");
  });
});

describe("DynamicPreview", () => {
  const render = (p: Parameters<typeof DynamicPreview>[0]) => renderToStaticMarkup(createElement(DynamicPreview, p));
  it("без гурту — підказка", () => {
    expect(render({ preview: { state: "idle", items: [], total: 0 }, hasGroup: false })).toContain(
      "Оберіть гурт, щоб побачити картки",
    );
  });
  it("0 карток — можна зберегти", () => {
    const html = render({ preview: { state: "ready", items: [], total: 0 }, hasGroup: true });
    expect(html).toContain("Зараз підходить");
    expect(html).toContain("Темплейт можна зберегти");
  });
  it("розбивка за альбомами, «Показано N з M»", () => {
    const items = [item(1, "Love Dive"), item(2, "Love Dive"), item(3, null)];
    const html = render({ preview: { state: "ready", items, total: 90 }, hasGroup: true });
    expect(html).toContain("Love Dive · 2, Інше · 1…");
    expect(html).toContain("Показано 3 з 90");
  });
  it("понад 1000 — попередження", () => {
    const html = render({ preview: { state: "ready", items: [item(1, null)], total: 1500 }, hasGroup: true });
    expect(html).toContain("Забагато карток (1500): максимум 1000");
  });
  it("помилка", () => {
    expect(render({ preview: { state: "error", items: [], total: 0 }, hasGroup: true })).toContain(
      "Не вдалося завантажити перегляд",
    );
  });
  it("previewBreakdown зберігає порядок появи", () => {
    expect(previewBreakdown([item(1, "B"), item(2, "A"), item(3, "B")])).toEqual([
      { title: "B", count: 2 },
      { title: "A", count: 1 },
    ]);
  });
});

describe("FreezeTemplateButton", () => {
  it("кнопка «Заморозити» з прихованим templateId", () => {
    const html = renderToStaticMarkup(
      createElement(FreezeTemplateButton, { templateId: "t1", cards: 12, sections: 3 }),
    );
    expect(html).toContain("Заморозити");
    expect(html).toContain('name="templateId"');
    expect(html).toContain('value="t1"');
    expect(html).not.toContain('disabled=""');
  });
  it("disabledReason вимикає кнопку", () => {
    const html = renderToStaticMarkup(
      createElement(FreezeTemplateButton, { templateId: "t1", cards: 0, sections: 0, disabledReason: "Забагато" }),
    );
    expect(html).toContain('disabled=""');
    expect(html).toContain('title="Забагато"');
  });
});
