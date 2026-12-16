import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Camera } from "lucide-react";
import { SegmentedControl } from "./segmented-control";
import { ChoiceChip } from "./choice-chip";

const OPTS = [
  { value: "a", label: "Альфа" },
  { value: "b", label: "Бета" },
  { value: "c", label: "Гама" },
] as const;
const seg = (p: Record<string, unknown> = {}) =>
  renderToStaticMarkup(createElement(SegmentedControl, { legend: "Тип", name: "kind", options: OPTS, ...p } as never));
const chip = (p: Record<string, unknown> = {}) =>
  renderToStaticMarkup(createElement(ChoiceChip, { label: "Тег", name: "tag", value: "1", ...p } as never));

describe("SegmentedControl a11y", () => {
  it("legend — перший дочірній fieldset, видима за замовчуванням", () => {
    const h = seg();
    expect(h).toMatch(/^<fieldset[^>]*><legend[^>]*>Тип<\/legend>/);
    expect(h).not.toMatch(/<legend[^>]*sr-only/);
  });
  it("legendHidden -> sr-only (лишається в DOM для скрінрідерів)", () => {
    expect(seg({ legendHidden: true })).toMatch(/<legend[^>]*sr-only[^>]*>Тип<\/legend>/);
  });
  it("кожен radio обгорнутий у label з текстом; radio — sr-only, не display:none", () => {
    const h = seg();
    expect(h.match(/<label/g)).toHaveLength(3);
    for (const t of ["Альфа", "Бета", "Гама"]) expect(h).toContain(`>${t}</span>`);
    expect(h).not.toMatch(/<input[^>]*type="radio"[^>]*class="[^"]*\bhidden\b/);
    expect(h.match(/<input[^>]*class="sr-only"/g)).toHaveLength(3);
  });
  it("не має role=radiogroup/aria-pressed (нативні radio в fieldset)", () => {
    const h = seg();
    expect(h).not.toContain("aria-pressed");
    expect(h).not.toContain('type="checkbox"');
  });
  it("рівно один checked для value; жодного без value/defaultValue", () => {
    expect(seg({ value: "b", onChange: () => {} }).match(/checked=""/g)).toHaveLength(1);
    expect(seg().match(/checked=""/g)).toBeNull();
  });
  it("value, що не збігається з жодним варіантом -> жодного checked", () => {
    expect(seg({ value: "zzz", onChange: () => {} }).match(/checked=""/g)).toBeNull();
  });
  it("disabled -> fieldset disabled (вимикає всі radio)", () => {
    expect(seg({ disabled: true })).toMatch(/<fieldset[^>]*disabled=""/);
    expect(seg()).not.toMatch(/<fieldset[^>]*disabled/);
  });
  it("іконка декоративна (aria-hidden), не дублює назву", () => {
    const h = seg({ options: [{ value: "a", label: "Альфа", icon: Camera }] });
    expect(h).toMatch(/<svg[^>]*aria-hidden="true"/);
  });
  it("унікальні value у radio, однакове name", () => {
    const h = seg();
    const vals = [...h.matchAll(/<input[^>]*value="([^"]*)"/g)].map((m) => m[1]);
    expect(new Set(vals).size).toBe(vals.length);
    expect(h.match(/name="kind"/g)).toHaveLength(3);
  });
  it("спецсимволи в label екрануються", () => {
    const h = seg({ options: [{ value: "x", label: "<b>&</b>" }] });
    expect(h).toContain("&lt;b&gt;&amp;&lt;/b&gt;");
    expect(h).not.toContain("<b>");
  });
});

describe("ChoiceChip a11y", () => {
  it("label обгортає checkbox і видимий текст", () => {
    const h = chip();
    expect(h).toMatch(/^<label[^>]*><input[^>]*type="checkbox"/);
    expect(h).toContain(">Тег</span>");
  });
  it("native checkbox sr-only (peer), не radio", () => {
    const h = chip();
    expect(h).toMatch(/<input[^>]*class="peer sr-only"/);
    expect(h).not.toContain('type="radio"');
  });
  it("defaultChecked / checked -> checked; без -> ні", () => {
    expect(chip({ defaultChecked: true })).toMatch(/checked=""/);
    expect(chip({ checked: true, onChange: () => {} })).toMatch(/checked=""/);
    expect(chip()).not.toMatch(/checked=""/);
  });
  it("disabled передається на input", () => {
    expect(chip({ disabled: true })).toMatch(/<input[^>]*disabled=""/);
  });
  it("прокинуті name/value/aria-* лишаються, а type не перекривається", () => {
    const h = chip({ "aria-label": "Тег X", type: "radio" });
    expect(h).toContain('aria-label="Тег X"');
    expect(h).toContain('type="checkbox"');
    expect(h).not.toContain('type="radio"');
    expect(h).toContain('name="tag"');
  });
  it("галочка aria-hidden; title містить повну назву", () => {
    const h = chip({ label: "Дуже довга назва тегу для обрізання" });
    expect(h).toMatch(/<svg[^>]*aria-hidden="true"/);
    expect(h).toContain('title="Дуже довга назва тегу для обрізання"');
  });
  it("className застосовується до пілюлі, а не до input", () => {
    const h = chip({ className: "custom-x" });
    expect(h).toMatch(/<span[^>]*class="[^"]*custom-x/);
    expect(h).not.toMatch(/<input[^>]*custom-x/);
  });
});
