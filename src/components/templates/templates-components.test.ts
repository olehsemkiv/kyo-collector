import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/components/card-image", () => ({
  CardImage: () => createElement("img", { alt: "" }),
}));

import { TemplateCardTile } from "./template-card-tile";
import { ProgressBar } from "./progress-bar";
import type { TemplateItem } from "@/lib/types/template";

const item = (over: Partial<TemplateItem> = {}): TemplateItem => ({
  section_id: "s",
  position: 1,
  card_id: "11111111-1111-4111-8111-111111111111",
  caption: "Cap",
  image_path: "x",
  group_id: "g",
  group_name: "G",
  group_kind: "group",
  member_id: "m",
  member_name: "Mina",
  member_ids: ["m"],
  member_names: "Mina",
  album_id: null,
  album_title: null,
  status: null,
  ...over,
});
const tile = (props: Parameters<typeof TemplateCardTile>[0]) =>
  renderToStaticMarkup(createElement(TemplateCardTile, props));

describe("TemplateCardTile", () => {
  it("have: зелений шар, ✓, aria-label зі статусом", () => {
    const html = tile({ item: item({ status: "have" }), showMember: false });
    expect(html).toContain('data-state="have"');
    expect(html).toContain('aria-label="Cap — є"');
    expect(html).toContain("bg-photo-have");
    expect(html).not.toContain("bg-photo-shipping");
  });

  it("shipping: жовтий шар, без зеленого", () => {
    const html = tile({ item: item({ status: "shipping" }), showMember: false });
    expect(html).toContain('data-state="shipping"');
    expect(html).toContain('aria-label="Cap — в дорозі"');
    expect(html).toContain("bg-photo-shipping");
    expect(html).not.toContain("bg-photo-have");
  });

  it("wishlist / без запису: без шару, статус «бракує»", () => {
    for (const status of ["wishlist", null] as const) {
      const html = tile({ item: item({ status }), showMember: false });
      expect(html).toContain('data-state="none"');
      expect(html).not.toContain("bg-photo-have");
      expect(html).not.toContain("bg-photo-shipping");
      expect(html).toContain('aria-label="Cap — бракує"');
    }
  });

  it("шари й ✓ приховані від скрінрідера", () => {
    const html = tile({ item: item({ status: "have" }), showMember: false });
    expect(html).toContain('aria-hidden="true"');
  });

  it("посилання: з from для друга, без нього для себе", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    expect(tile({ item: item(), showMember: false })).toContain(`href="/cards/${id}"`);
    expect(tile({ item: item(), fromUsername: "a b", showMember: false })).toContain(
      `href="/cards/${id}?from=a%20b"`,
    );
  });

  it("рядок учасниці лише за showMember і наявності імені", () => {
    expect(tile({ item: item(), showMember: true })).toContain("Mina");
    expect(tile({ item: item(), showMember: false })).not.toContain("Mina");
    expect(tile({ item: item({ member_name: null, member_names: null }), showMember: true })).not.toContain("text-muted");
  });
});

const bar = (have: number, shipping: number, total: number) =>
  renderToStaticMarkup(createElement(ProgressBar, { have, shipping, total, label: "Прогрес" }));

describe("ProgressBar", () => {
  it("відсоток лише з have, округлення вниз", () => {
    expect(bar(1, 0, 3)).toContain("1 / 3 · 33 %");
    expect(bar(2, 0, 3)).toContain("2 / 3 · 66 %");
    expect(bar(199, 0, 200)).toContain("99 %");
  });

  it("shipping не входить у відсоток, показується окремо", () => {
    const html = bar(1, 2, 4);
    expect(html).toContain("1 / 4 · 25 %");
    expect(html).toContain("+2 в дорозі");
    expect(bar(1, 0, 4)).not.toContain("в дорозі");
  });

  it("total 0: прочерк і ширина 0", () => {
    const html = bar(0, 0, 0);
    expect(html).toContain("0 / 0 · —");
    expect(html).toContain("width:0%");
  });

  it("смуга: progress-fill і --progress, без bg-have", () => {
    const half = bar(1, 0, 2);
    expect(half).toContain("progress-fill");
    expect(half).not.toContain("bg-have");
    expect(half).toContain("--progress:50");
    expect(bar(0, 0, 0)).toContain("--progress:0");
    expect(bar(3, 0, 3)).toContain("--progress:100");
  });

  it("--progress: дробове значення без округлення, 0/50/100 і за межами", () => {
    expect(bar(1, 0, 3)).toContain("--progress:33.33333333333333");
    expect(bar(0, 0, 5)).toContain("--progress:0");
    expect(bar(5, 0, 5)).toContain("--progress:100");
    // have > total (неузгоджені дані): ширина й --progress обмежені 100 у JS,
    // а overflow-hidden на доріжці — додаткова страховка.
    const over = bar(6, 0, 5);
    expect(over).toContain("--progress:100");
    expect(over).toContain("overflow-hidden");
  });

  it("a11y: role=progressbar з aria-valuenow = have", () => {
    const html = bar(3, 1, 10);
    expect(html).toContain('role="progressbar"');
    expect(html).toContain('aria-label="Прогрес"');
    expect(html).toContain('aria-valuenow="3"');
    expect(html).toContain('aria-valuemax="10"');
    expect(bar(0, 0, 0)).toContain('aria-valuemax="1"');
    expect(html).toContain("3 з 10");
  });
});
