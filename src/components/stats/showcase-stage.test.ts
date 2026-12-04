import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/components/collection/feature-toggle", () => ({
  FeatureToggle: () => createElement("button", { "data-toggle": "1" }),
}));

import type { CardListItem } from "@/lib/types/card";
import { ShowcaseEmpty } from "./showcase-empty";
import { ShowcaseStage } from "./showcase-stage";

function card(i: number): CardListItem {
  return {
    id: `card-${i}`,
    caption: `Підпис ${i}`,
    image_path: "x",
    quantity: 1,
    created_at: "2026-01-01",
    status: "have",
    group: { id: "g", name: "Група", kind: "group" },
    member: { id: "m", name: `Учасниця ${i}` },
    album_title: `Альбом ${i}`,
    featured: true,
  };
}
const cards = (n: number) => Array.from({ length: n }, (_, i) => card(i));
const render = (n: number, isOwner: boolean, fromUsername?: string) =>
  renderToStaticMarkup(createElement(ShowcaseStage, { items: cards(n), isOwner, fromUsername }));

describe("ShowcaseStage", () => {
  it("12 карток -> 12 <li>, лише перша data-hero", () => {
    const html = render(12, true);
    expect(html.match(/<li[\s>]/g)).toHaveLength(12);
    expect(html.match(/data-hero/g)).toHaveLength(1);
    expect(html.indexOf("data-hero")).toBeLessThan(html.indexOf("card-1"));
  });

  it("власник бачить зірочки, друг — ні (і жодного бейджа «У вітрині»)", () => {
    expect(render(12, true).match(/data-toggle/g)).toHaveLength(12);
    const friend = render(12, false, "bob");
    expect(friend).not.toContain("data-toggle");
    expect(friend).not.toContain("У вітрині");
  });

  it("посилання: друг -> ?from=, власник -> без", () => {
    expect(render(2, false, "a b")).toContain('href="/cards/card-0?from=a%20b"');
    const own = render(2, true);
    expect(own).toContain('href="/cards/card-0"');
    expect(own).not.toContain("?from=");
  });

  it("підпис і підзаголовок видимі, голограма aria-hidden", () => {
    const html = render(3, false);
    for (let i = 0; i < 3; i++) {
      expect(html).toContain(`>Підпис ${i}<`);
      expect(html).toContain(`>Група · Учасниця ${i} · Альбом ${i}<`);
    }
    expect(html).not.toContain("sr-only");
    expect(html.match(/aria-hidden="true" class="holo[ "]/g)).toHaveLength(3);
  });

  it("список з aria-label, заголовок h2 пов'язаний через aria-labelledby", () => {
    const html = render(3, false);
    expect(html).toContain('<ul role="list" aria-label="Картки у вітрині"');
    const id = html.match(/aria-labelledby="([^"]+)"/)?.[1];
    expect(id).toBeTruthy();
    expect(html).toContain(`<h2 id="${id}"`);
    expect(html).toContain(">Вітрина</h2>");
  });

  it("5+ карток: головна в окремому <ul>, решта у стрічці другого <ul>; до 4 — один <ul>", () => {
    const grid = render(8, false);
    const uls = grid.match(/<ul\b[^>]*>[\s\S]*?<\/ul>/g) ?? [];
    expect(uls).toHaveLength(2);
    expect(uls[0]!.match(/<li[\s>]/g)).toHaveLength(1);
    expect(uls[0]!).toContain("data-hero");
    expect(uls[1]!.match(/<li[\s>]/g)).toHaveLength(7);
    expect(uls[1]!).toContain("overflow-x-auto");
    expect(render(4, false).match(/<ul\b/g)).toHaveLength(1);
    expect(render(1, false).match(/<ul\b/g)).toHaveLength(1);
  });

  it("<li> статичний, підйом на внутрішньому .stage-lift", () => {
    const html = render(2, false);
    expect(html.match(/class="stage-lift /g)).toHaveLength(2);
  });

  it("лічильник N / 12 лише у власника", () => {
    expect(render(3, true)).toContain("3 / 12");
    expect(render(3, false)).not.toContain("/ 12");
  });

  it("нахил --tilt є, головна має holo-idle, решта — ні", () => {
    const html = render(4, false);
    expect(html).toContain("--tilt:-2deg");
    expect(html.match(/--tilt:/g)).toHaveLength(4);
    expect(html.match(/holo-idle/g)).toHaveLength(1);
  });

  it("зірочка не всередині <a>", () => {
    const html = render(12, true);
    for (const a of html.match(/<a\b[\s\S]*?<\/a>/g) ?? []) expect(a).not.toContain("data-toggle");
  });
});

describe("ShowcaseEmpty", () => {
  it("запрошення з кнопкою на /cards і декоративними силуетами", () => {
    const html = renderToStaticMarkup(createElement(ShowcaseEmpty));
    expect(html).toContain("Тут стоятимуть ваші найкращі картки");
    expect(html).toContain('href="/cards"');
    expect(html).toContain("Обрати картки");
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain("border-dashed");
    expect(html).toContain("Остання");
    expect(html).not.toContain("Перша");
    expect(html.replace(/motion-safe:-?rotate-6/g, "")).not.toContain("rotate-6");
  });
});
