import { describe, expect, it } from "vitest";
import type { TemplateItem, TemplateSection } from "@/lib/types/template";
import {
  buildTemplateView,
  cardAriaLabel,
  cardState,
  parseTemplateViewParams,
  progress,
  showsMemberLine,
} from "./progress";

const sec = (id: string, position: number): TemplateSection => ({ id, title: id, position, album: null });
const item = (
  section_id: string,
  position: number,
  status: TemplateItem["status"],
  member_id: string | null = null,
): TemplateItem => ({
  section_id,
  position,
  card_id: `${section_id}-${position}`,
  caption: `c${position}`,
  image_path: "x",
  group_id: "g",
  group_name: "G",
  group_kind: "group",
  member_ids: member_id ? [member_id] : [],
  member_names: null,
  member_id,
  member_name: null,
  album_id: null,
  album_title: null,
  status,
});

describe("cardState", () => {
  it("мапить статуси", () => {
    expect(cardState("have")).toBe("have");
    expect(cardState("shipping")).toBe("shipping");
    expect(cardState("wishlist")).toBe("wishlist");
    expect(cardState(null)).toBe("missing");
    expect(cardState(undefined)).toBe("missing");
  });
});

describe("progress", () => {
  it("shipping не впливає на percent", () => {
    expect(progress(["have", "have", "shipping", "wishlist", null])).toEqual({
      total: 5,
      have: 2,
      shipping: 1,
      percent: 40,
    });
  });
  it("floor", () => {
    expect(progress(["have", "have", null]).percent).toBe(66);
    const s = [...Array(999).fill("have"), null];
    expect(progress(s).percent).toBe(99);
  });
  it("порожній -> null", () => {
    expect(progress([]).percent).toBeNull();
  });
});

describe("buildTemplateView", () => {
  const sections = [sec("b", 2), sec("a", 1), sec("c", 3)];
  const items = [
    item("a", 2, "have"),
    item("a", 1, "shipping"),
    item("b", 1, "have"),
    item("b", 2, "have"),
    item("zzz", 1, "have"),
  ];
  it("порядок розділів і карток, порожній розділ лишається, невідомий ігнорується", () => {
    const v = buildTemplateView(sections, items, "all");
    expect(v.sections.map((s) => s.section.id)).toEqual(["a", "b", "c"]);
    expect(v.sections[0].cards.map((c) => c.position)).toEqual([1, 2]);
    expect(v.sections[2].cards).toEqual([]);
    expect(v.progress).toEqual({ total: 4, have: 3, shipping: 1, percent: 75 });
  });
  it("show=missing", () => {
    const v = buildTemplateView(sections, items, "missing");
    expect(v.sections[0].cards).toEqual([]);
    expect(v.sections[0].complete).toBe(false); // shipping не є «зібрано»
    expect(v.sections[1].complete).toBe(true);
    expect(v.sections[2].complete).toBe(false); // порожній
    expect(v.progress.total).toBe(4); // прогрес не залежить від фільтра
  });
  it("wishlist і відсутні лишаються в missing", () => {
    const v = buildTemplateView([sec("a", 1)], [item("a", 1, "wishlist"), item("a", 2, null)], "missing");
    expect(v.sections[0].cards).toHaveLength(2);
  });
});

describe("showsMemberLine", () => {
  it("кілька учасниць", () => {
    expect(showsMemberLine([{ member_ids: ["1"] }, { member_ids: ["1"] }])).toBe(false);
    expect(showsMemberLine([{ member_ids: [] }, { member_ids: ["1"] }])).toBe(false);
    expect(showsMemberLine([{ member_ids: ["1"] }, { member_ids: ["2"] }])).toBe(true);
    expect(showsMemberLine([{ member_ids: ["1", "2"] }])).toBe(true); // юніт
  });
});

describe("parseTemplateViewParams", () => {
  it("show", () => {
    expect(parseTemplateViewParams({ show: "missing" }).show).toBe("missing");
    expect(parseTemplateViewParams({ show: "MISSING" }).show).toBe("all");
    expect(parseTemplateViewParams({ show: "foo" }).show).toBe("all");
    expect(parseTemplateViewParams({ show: ["missing", "x"] }).show).toBe("missing");
    expect(parseTemplateViewParams({}).show).toBe("all");
  });
});

describe("cardAriaLabel", () => {
  it("тексти", () => {
    expect(cardAriaLabel("V1", "have")).toBe("V1 — є");
    expect(cardAriaLabel("V2", "shipping")).toBe("V2 — в дорозі");
    expect(cardAriaLabel("V3", "missing")).toBe("V3 — бракує");
  });
});
