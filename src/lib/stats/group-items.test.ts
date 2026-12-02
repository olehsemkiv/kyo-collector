import { describe, expect, it } from "vitest";
import { bucketSlices, GROUP_FORMS, groupItems, groupTotals, plural, toSlices } from "./slices";

describe("groupItems («Усі групи» — розподіл за групами)", () => {
  const rows = [
    { group_id: "ive", group_name: "IVE", cards: 7, copies: 8 },
    { group_id: "ive", group_name: "IVE", cards: 4, copies: 4 },
    { group_id: "itzy", group_name: "ITZY", cards: 2, copies: 2 },
  ];

  it("один елемент на групу з сумами карток і копій", () => {
    expect(groupItems(groupTotals(rows))).toEqual([
      { key: "ive", label: "IVE", cards: 11, copies: 12, kind: "item" },
      { key: "itzy", label: "ITZY", cards: 2, copies: 2, kind: "item" },
    ]);
  });

  it("відсотки в сумі 100", () => {
    const slices = toSlices(bucketSlices(groupItems(groupTotals(rows))));
    expect(slices.reduce((s, x) => s + x.percent, 0)).toBe(100);
  });

  it("понад 8 груп — «Інші (N груп)»", () => {
    const many = Array.from({ length: 10 }, (_, i) => ({
      group_id: `g${i}`,
      group_name: `G${i}`,
      cards: 10 - i,
      copies: 10 - i,
    }));
    const slices = bucketSlices(groupItems(groupTotals(many)), {
      otherLabel: (k) => `Інші (${k} ${plural(k, GROUP_FORMS)})`,
    });
    expect(slices).toHaveLength(8);
    expect(slices.at(-1)).toMatchObject({ kind: "other", label: "Інші (3 групи)", cards: 6 });
  });
});
