import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TagPicker } from "./tag-picker";

const P = "44444444-4444-4444-8444-444444444444";
const R1 = "55555555-5555-4555-8555-555555555555";
const R2 = "66666666-6666-4666-8666-666666666666";
const tags = [
  { id: P, name: "POB", is_system: true },
  { id: R1, name: "Dicon", is_system: false },
  { id: R2, name: "Lightstick", is_system: false },
];
const render = (p: Partial<Parameters<typeof TagPicker>[0]> = {}) =>
  renderToStaticMarkup(h(TagPicker, { idPrefix: "t", name: "tagIds", tags, selected: [], ...p }));

describe("TagPicker", () => {
  it("основний тег — чип, решта — combobox «Інші теги…»", () => {
    const m = render();
    expect(m.match(/type="checkbox"/g)).toHaveLength(1);
    expect(m).toContain('id="t-more"');
    expect(m).toContain("Інші теги…");
  });
  it("керований режим: вибраний основний — checked, вибраний інший — hidden + чип з «×»", () => {
    const m = render({ selected: [P, R1], onChange: () => {} });
    expect(m).toMatch(/checked=""/);
    expect(m).toContain(`<input type="hidden" name="tagIds" value="${R1}"`);
    expect(m).toContain('aria-label="Прибрати тег Dicon"');
    expect(m).not.toContain('aria-label="Прибрати тег Lightstick"');
  });
  it("фільтри (без onChange): чипів-«×» немає", () => {
    const m = render({ selected: [R1], onCommitRest: () => {} });
    expect(m).not.toContain("Прибрати тег");
    expect(m).toContain(`<input type="hidden" name="tagIds" value="${R1}"`);
  });
  it("без не-основних тегів поля «Інші теги» немає; ліміт показує підказку", () => {
    const m = render({ tags: [tags[0]], selected: [P], onChange: () => {}, max: 1 });
    expect(m).not.toContain("t-more");
    expect(m).toContain("Досягнуто ліміт: 1 тегів на картку");
  });
});
