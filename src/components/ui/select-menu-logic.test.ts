import { describe, expect, it } from "vitest";
import {
  filterOptions,
  groupOptions,
  isResetAllKey,
  shouldIgnoreTriggerClick,
  spaceExtendsBuffer,
  moveActive,
  sameSelection,
  summaryText,
  toggleValue,
  typeahead,
  type SelectOption,
} from "./select-menu-logic";

describe("moveActive", () => {
  it("ArrowDown/Up без зациклення", () => {
    expect(moveActive("ArrowDown", 0, 3)).toBe(1);
    expect(moveActive("ArrowDown", 2, 3)).toBe(2);
    expect(moveActive("ArrowUp", 1, 3)).toBe(0);
    expect(moveActive("ArrowUp", 0, 3)).toBe(0);
  });
  it("з «нічого не активне»: вниз -> перша, вгору -> остання", () => {
    expect(moveActive("ArrowDown", -1, 3)).toBe(0);
    expect(moveActive("ArrowUp", -1, 3)).toBe(2);
  });
  it("Home/End", () => {
    expect(moveActive("Home", 2, 5)).toBe(0);
    expect(moveActive("End", 1, 5)).toBe(4);
  });
  it("PageDown/PageUp ±10 з обмеженням", () => {
    expect(moveActive("PageDown", 2, 30)).toBe(12);
    expect(moveActive("PageDown", 25, 30)).toBe(29);
    expect(moveActive("PageUp", 15, 30)).toBe(5);
    expect(moveActive("PageUp", 3, 30)).toBe(0);
  });
  it("порожній список -> -1; невідома клавіша не змінює індекс", () => {
    expect(moveActive("ArrowDown", 0, 0)).toBe(-1);
    expect(moveActive("x", 1, 3)).toBe(1);
  });
});

describe("typeahead", () => {
  const labels = ["Спочатку нові", "Спочатку старі", "Підпис А–Я", "Група → учасниця"];
  it("префікс без урахування регістру (кирилиця)", () => {
    expect(typeahead("п", labels, -1)).toBe(2);
    expect(typeahead("П", labels, -1)).toBe(2);
    expect(typeahead("гр", labels, 0)).toBe(3);
  });
  it("довший префікс уточнює з поточної позиції", () => {
    expect(typeahead("спочатку с", labels, 0)).toBe(1);
    expect(typeahead("спо", labels, 1)).toBe(1);
  });
  it("повтор тієї самої літери циклічно переходить до наступної", () => {
    expect(typeahead("с", labels, 0)).toBe(1);
    expect(typeahead("с", labels, 1)).toBe(0);
    expect(typeahead("сс", labels, 0)).toBe(1);
  });
  it("латиниця й відсутність збігу", () => {
    expect(typeahead("iv", ["ITZY", "IVE"], -1)).toBe(1);
    expect(typeahead("z", labels, 0)).toBe(-1);
    expect(typeahead("", labels, 0)).toBe(-1);
    expect(typeahead("a", [], 0)).toBe(-1);
  });
});

describe("filterOptions", () => {
  const opts = [
    { label: "Revive+", description: "2024" },
    { label: "Eleven", description: "2021" },
    { label: "Empathy" },
  ];
  it("підрядок без урахування регістру", () => {
    expect(filterOptions(opts, "REV").map((o) => o.label)).toEqual(["Revive+"]);
    expect(filterOptions(opts, "e").length).toBe(3);
  });
  it("шукає й у description (рік)", () => {
    expect(filterOptions(opts, "2021").map((o) => o.label)).toEqual(["Eleven"]);
  });
  it("порожній запит повертає все; без збігів — []", () => {
    expect(filterOptions(opts, "  ")).toBe(opts);
    expect(filterOptions(opts, "zzz")).toEqual([]);
  });
});

describe("toggleValue / sameSelection", () => {
  it("додає й прибирає без мутації", () => {
    const a = ["x"];
    expect(toggleValue(a, "y")).toEqual(["x", "y"]);
    expect(toggleValue(a, "x")).toEqual([]);
    expect(a).toEqual(["x"]);
  });
  it("рівність як множин: порядок не важить", () => {
    expect(sameSelection(["a", "b"], ["b", "a"])).toBe(true);
    expect(sameSelection(["a"], ["a", "b"])).toBe(false);
    expect(sameSelection([], [])).toBe(true);
    expect(sameSelection(["a", "a"], ["a"])).toBe(true);
  });
});

describe("summaryText", () => {
  const p = { placeholder: "Усі гурти й виконавці" };
  it("0 / 1 / 2 / 3+", () => {
    expect(summaryText([], p)).toBe("Усі гурти й виконавці");
    expect(summaryText(["IVE"], p)).toBe("IVE");
    expect(summaryText(["IVE", "ITZY"], p)).toBe("IVE, ITZY");
    expect(summaryText(["IVE", "ITZY", "aespa"], p)).toBe("IVE +2");
    expect(summaryText(["IVE", "ITZY", "aespa", "NMIXX"], p)).toBe("IVE +3");
  });
});

describe("groupOptions", () => {
  const o = (value: string, section?: string): SelectOption => ({ value, label: value, section });
  it("без секцій — плоский список з індексами", () => {
    const g = groupOptions([o("a"), o("b")]);
    expect(g.flat.map((x) => x.value)).toEqual(["a", "b"]);
    expect(g.items.map((i) => (i.type === "option" ? i.entry.index : -1))).toEqual([0, 1]);
  });
  it("секції в порядку списку, індекси наскрізні, порожні секції пропущено", () => {
    const g = groupOptions(
      [o("y1", "B"), o("x1", "A"), o("y2", "B")],
      [
        { id: "A", label: "Гурт A" },
        { id: "C", label: "Порожня" },
        { id: "B", label: "Гурт B" },
      ],
    );
    expect(g.flat.map((x) => x.value)).toEqual(["x1", "y1", "y2"]);
    expect(g.items.map((i) => (i.type === "section" ? i.label : "?"))).toEqual(["Гурт A", "Гурт B"]);
    const second = g.items[1];
    expect(second.type === "section" && second.entries.map((e) => e.index)).toEqual([1, 2]);
  });
  it("опції з невідомою секцією — в кінці без заголовка", () => {
    const g = groupOptions([o("z", "Z"), o("a", "A")], [{ id: "A", label: "A" }]);
    expect(g.flat.map((x) => x.value)).toEqual(["a", "z"]);
    expect(g.items[1].type).toBe("option");
  });
});

describe("клавіатура й захист кліку", () => {
  it("пробіл продовжує typeahead-буфер лише коли набір триває", () => {
    expect(spaceExtendsBuffer("")).toBe(false);
    expect(spaceExtendsBuffer("ai")).toBe(true);
    expect(typeahead("ai m", ["Aespa", "Ai Ma", "Ai Mi"], 0)).toBe(1);
    expect(typeahead("ai x", ["Aespa", "Ai Mi"], 0)).toBe(-1);
  });
  it("Backspace/Delete скидає все при порожньому пошуку або з Ctrl", () => {
    expect(isResetAllKey("Backspace", { ctrl: false, query: "" })).toBe(true);
    expect(isResetAllKey("Delete", { ctrl: false, query: "" })).toBe(true);
    expect(isResetAllKey("Backspace", { ctrl: false, query: "iv" })).toBe(false);
    expect(isResetAllKey("Backspace", { ctrl: true, query: "iv" })).toBe(true);
    expect(isResetAllKey("a", { ctrl: true, query: "" })).toBe(false);
  });
  it("клік по тригеру відразу після закриття ігнорується (<150 мс)", () => {
    expect(shouldIgnoreTriggerClick(null, 1000)).toBe(false);
    expect(shouldIgnoreTriggerClick(1000, 1050)).toBe(true);
    expect(shouldIgnoreTriggerClick(1000, 1200)).toBe(false);
  });
});
