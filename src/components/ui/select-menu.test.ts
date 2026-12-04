import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SelectMenu, type SelectOption } from "./select-menu";

const opt = (value: string, label: string, extra: Partial<SelectOption> = {}): SelectOption => ({
  value,
  label,
  ...extra,
});

const few = [opt("a", "IVE"), opt("b", "ITZY"), opt("c", "aespa")];
const many = Array.from({ length: 9 }, (_, i) => opt(`v${i}`, `Опція ${i}`));

type Over = Partial<Parameters<typeof SelectMenu>[0]>;
const render = (over: Over = {}) =>
  renderToStaticMarkup(
    h(SelectMenu, {
      id: "f-x",
      name: "x",
      labelId: "f-x-label",
      label: "Гурт",
      options: few,
      multiple: true,
      value: [],
      placeholder: "Усі гурти",
      onCommit: () => {},
      ...over,
    }),
  );

describe("SelectMenu (розмітка)", () => {
  it("закритий тригер: combobox з aria-атрибутами", () => {
    const m = render();
    const trigger = m.match(/<button[^>]*>/)![0];
    expect(trigger).toContain('type="button"');
    expect(trigger).toContain('id="f-x"');
    expect(trigger).toContain('role="combobox"');
    expect(trigger).toContain('aria-haspopup="listbox"');
    expect(trigger).toContain('aria-expanded="false"');
    expect(trigger).toContain('aria-controls="f-x-listbox"');
    expect(trigger).toContain('aria-labelledby="f-x-label f-x"');
    expect(m).toContain("Усі гурти");
  });

  it("поповер має popover=\"auto\"", () => {
    expect(render()).toMatch(/<div[^>]*id="f-x-panel"[^>]*popover="auto"|<div[^>]*popover="auto"[^>]*id="f-x-panel"/);
  });

  it("hidden input на кожне закомічене значення; текст — зведення", () => {
    const m = render({ value: ["a", "b", "c"] });
    expect(m.match(/<input type="hidden" name="x" value="[abc]"\/>/g)).toHaveLength(3);
    expect(m).toContain("IVE +2");
    const two = render({ value: ["a", "b"] });
    expect(two).toContain("IVE, ITZY");
  });

  it("disabled + disabledText замість зведення", () => {
    const m = render({ disabled: true, disabledText: "Спершу оберіть групу" });
    expect(m.match(/<button[^>]*>/)![0]).toContain('disabled=""');
    expect(m).toContain("Спершу оберіть групу");
    expect(m).not.toContain("Усі гурти</span>");
  });

  it("defaultOpen: aria-expanded=true, listbox, aria-multiselectable лише в мульти", () => {
    const multi = render({ defaultOpen: true });
    expect(multi.match(/<button[^>]*>/)![0]).toContain('aria-expanded="true"');
    expect(multi).toMatch(/<ul[^>]*role="listbox"[^>]*aria-multiselectable="true"|<ul[^>]*aria-multiselectable="true"[^>]*role="listbox"/);
    const single = render({ defaultOpen: true, multiple: false, value: ["a"] });
    expect(single).toContain('role="listbox"');
    expect(single).not.toContain("aria-multiselectable");
  });

  it("aria-selected на вибраних опціях, listbox має aria-labelledby", () => {
    const m = render({ value: ["b"] });
    const opts = [...m.matchAll(/<li[^>]*role="option"[^>]*>/g)].map((x) => x[0]);
    expect(opts).toHaveLength(3);
    expect(opts.map((o) => /aria-selected="true"/.test(o))).toEqual([false, true, false]);
    expect(m).toMatch(/<ul[^>]*role="listbox"[^>]*aria-labelledby="f-x-label"|<ul[^>]*aria-labelledby="f-x-label"[^>]*role="listbox"/);
  });

  it("секції: role=group з aria-labelledby на заголовок", () => {
    const m = render({
      options: [opt("a", "Yujin", { section: "g1" }), opt("b", "Wonyoung", { section: "g1" }), opt("c", "Yeji", { section: "g2" })],
      sections: [
        { id: "g1", label: "IVE" },
        { id: "g2", label: "ITZY" },
      ],
    });
    expect(m.match(/role="group"/g)).toHaveLength(2);
    expect(m).toContain('aria-labelledby="f-x-sec-g1"');
    expect(m).toContain('id="f-x-sec-g1"');
    expect(m.indexOf("IVE</li>")).toBeLessThan(m.indexOf("Yujin"));
    expect(m.match(/role="option"/g)).toHaveLength(3);
  });

  it("поле пошуку лише коли опцій > 8 (або searchable)", () => {
    expect(render({ options: few })).not.toContain('aria-autocomplete="list"');
    const m = render({ options: many, searchPlaceholder: "Пошук гурту…" });
    expect(m).toContain('aria-autocomplete="list"');
    expect(m).toContain('placeholder="Пошук гурту…"');
    // поле пошуку не має name і не потрапляє у форму
    expect(m.match(/<input[^>]*aria-autocomplete[^>]*>/)![0]).not.toContain("name=");
    expect(render({ options: few, searchable: true })).toContain('aria-autocomplete="list"');
    expect(render({ options: many, searchable: false })).not.toContain('aria-autocomplete="list"');
  });

  it("мініатюри декоративні (alt=\"\"/aria-hidden)", () => {
    const m = render({ options: [opt("a", "IVE", { thumb: { path: null, shape: "square" } })] });
    expect(m).toMatch(/<div[^>]*aria-hidden="true"[^>]*>I<\/div>/);
    expect(m).not.toContain('role="img"');
  });

  it("підвал «Скинути» / «Готово» і лічильник лише в мульти", () => {
    const multi = render({ value: ["a"] });
    expect(multi).toContain("Скинути");
    expect(multi).toContain("Готово");
    expect(multi).toContain('aria-live="polite"');
    const single = render({ multiple: false, value: ["a"] });
    expect(single).not.toContain("Скинути");
    expect(single).not.toContain("Готово");
  });

  it("busy приглушує тригер", () => {
    expect(render({ busy: true }).match(/<button[^>]*>/)![0]).toContain("opacity-70");
  });
});
