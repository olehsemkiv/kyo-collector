import { describe, expect, it } from "vitest";
import type { GroupCard } from "@/lib/types/card";
import { buildAlbumPanel, buildAlbumSections, filterByMember } from "./binder";
import { buildTagChips, filterByTags, toggleTag } from "./tag-filter";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const C = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

function card(
  id: string,
  o: Partial<{ tags: string[]; status: GroupCard["status"]; album: string | null; members: string[] }> = {},
): GroupCard {
  return {
    id,
    caption: id,
    image_path: "x",
    quantity: 1,
    created_at: "2026-01-01",
    status: o.status ?? "have",
    group: { id: "g", name: "G", kind: "group" },
    members: (o.members ?? []).map((m) => ({ id: m, name: m })),
    album_title: null,
    album_id: o.album ?? null,
    tag_ids: o.tags ?? [],
  };
}

describe("filterByTags", () => {
  const cards = [card("1", { tags: [A] }), card("2", { tags: [B] }), card("3"), card("4", { tags: [A, B] })];
  it("порожній список — усі", () => expect(filterByTags(cards, [])).toBe(cards));
  it("один тег", () => expect(filterByTags(cards, [A]).map((c) => c.id)).toEqual(["1", "4"]));
  it("два теги = «будь-який»; без тегів не проходить; юніт один раз", () => {
    expect(filterByTags(cards, [A, B]).map((c) => c.id)).toEqual(["1", "2", "4"]);
  });
});

describe("toggleTag", () => {
  it("додає, прибирає, сортує, не мутує", () => {
    const src = [B];
    expect(toggleTag(src, A)).toEqual([A, B]);
    expect(src).toEqual([B]);
    expect(toggleTag([A, B], A)).toEqual([B]);
  });
});

describe("buildTagChips", () => {
  const tags = [
    { id: A, name: "Концерт", is_system: false },
    { id: B, name: "Альбомний", is_system: true },
    { id: C, name: "Журнал", is_system: false },
  ];
  it("лише теги з карток; have лише have; shipping-only не dimmed; відсутній у countCards dimmed", () => {
    const all = [
      card("1", { tags: [A] }),
      card("2", { tags: [A], status: "shipping" }),
      card("3", { tags: [C], status: "shipping" }),
      card("4", { tags: [B] }),
    ];
    const count = all.filter((c) => c.id !== "4");
    const chips = buildTagChips(all, count, tags);
    expect(chips.map((c) => c.id)).toEqual([B, C, A]);
    expect(chips.find((c) => c.id === A)).toMatchObject({ have: 1, dimmed: false });
    expect(chips.find((c) => c.id === C)).toMatchObject({ have: 0, dimmed: false });
    expect(chips.find((c) => c.id === B)).toMatchObject({ have: 0, dimmed: true });
  });
  it("невідомий id пропускається; юніт з тегом рахується раз; порядок uk-алфавіт", () => {
    const all = [card("1", { tags: [A, "unknown"], members: ["x", "y"] }), card("2", { tags: [C] })];
    const chips = buildTagChips(all, all, tags);
    expect(chips.map((c) => c.id)).toEqual([C, A]);
    expect(chips.find((c) => c.id === A)?.have).toBe(1);
  });
});

describe("учасниця + тег + «Інше»", () => {
  it("секції й лічильники панелі", () => {
    const AL = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    const all = [
      card("1", { tags: [A], members: ["m1"] }),
      card("2", { tags: [A], members: ["m2"] }),
      card("3", { tags: [B], members: ["m1"] }),
      card("4", { tags: [A], members: ["m1"], album: AL }),
    ];
    const f = filterByTags(filterByMember(all, "m1"), [A]);
    const meta = new Map([[AL, { id: AL, title: "Al", year: 2024, release_date: null, cover_path: null }]]);
    expect(buildAlbumSections(f, meta).map((s) => [s.key, s.cards.length])).toEqual([["none", 1], [AL, 1]]);
    expect(buildAlbumPanel(all, f, meta).map((p) => [p.key, p.have])).toEqual([["none", 1], [AL, 1]]);
  });
});

import { splitTagChips } from "./tag-filter";

describe("splitTagChips", () => {
  const chip = (id: string, have: number) => ({ id, name: id, have, dimmed: false });
  const chips = [chip("sys", 0), chip("a", 1), chip("b", 9), chip("c", 5), chip("d", 5), chip("e", 2)];
  const sys = new Set(["sys"]);

  it("видимі: основні + топ-N за have (рівні — за порядком); решта прихована; порядок збережено", () => {
    const { visible, hidden } = splitTagChips(chips, [], sys, 2);
    expect(visible.map((c) => c.id)).toEqual(["sys", "b", "c"]);
    expect(hidden.map((c) => c.id)).toEqual(["a", "d", "e"]);
  });
  it("вибраний прихований тег піднімається у видимі й не займає місце в топі", () => {
    const { visible, hidden } = splitTagChips(chips, ["e"], sys, 2);
    expect(visible.map((c) => c.id)).toEqual(["sys", "b", "c", "e"]);
    expect(hidden.map((c) => c.id)).toEqual(["a", "d"]);
  });
  it("ліміт 0 і великий ліміт; не мутує вхід", () => {
    expect(splitTagChips(chips, [], sys, 0).visible.map((c) => c.id)).toEqual(["sys"]);
    expect(splitTagChips(chips, [], sys, 99).hidden).toEqual([]);
    const copy = [...chips];
    splitTagChips(chips, [], sys, 1);
    expect(chips).toEqual(copy);
  });
});
