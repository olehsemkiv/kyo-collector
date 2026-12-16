import { describe, expect, it } from "vitest";
import type { GroupCard } from "@/lib/types/card";
import { buildMemberChips, compareCardsInAlbum, countStatuses, filterByMember, sanitizeGroupPageParams } from "./binder";

const YUNA = { id: "m-yuna", name: "Yuna" };
const YEJI = { id: "m-yeji", name: "Yeji" };
const RYUJIN = { id: "m-ryujin", name: "Ryujin" };

function card(id: string, members: GroupCard["members"], status: GroupCard["status"] = "have", caption = id): GroupCard {
  return {
    id,
    caption,
    image_path: "x",
    quantity: 1,
    created_at: "2026-01-01",
    status,
    group: { id: "g", name: "G", kind: "group" },
    members,
    album_title: null,
    album_id: null,
    tag_ids: [],
  };
}

const solo = card("a", [YUNA]);
const unit = card("b", [YEJI, YUNA]);
const whole = card("c", []);
const all = [solo, unit, whole];

describe("біндер з юніт-картками", () => {
  it("filterByMember включає юніт кожній учасниці", () => {
    expect(filterByMember(all, YUNA.id).map((c) => c.id)).toEqual(["a", "b"]);
    expect(filterByMember(all, YEJI.id).map((c) => c.id)).toEqual(["b"]);
    expect(filterByMember(all, RYUJIN.id)).toEqual([]);
    expect(filterByMember(all, null)).toBe(all);
  });

  it("чипи: юніт дає +1 have кожній учасниці; «уся група» чипа не дає", () => {
    const chips = buildMemberChips(all, []);
    expect(chips.map((c) => [c.name, c.have])).toEqual([
      ["Yeji", 1],
      ["Yuna", 2],
    ]);
  });

  it("чипи рахують лише have", () => {
    const chips = buildMemberChips([card("x", [YEJI, YUNA], "shipping")], []);
    expect(chips.map((c) => c.have)).toEqual([0, 0]);
  });

  it("countStatuses не подвоює: рахує картки", () => {
    expect(countStatuses(all)).toEqual({ have: 3, shipping: 0 });
  });

  it("compareCardsInAlbum: за підписом, юніт між одиночними, уся група в кінці", () => {
    const sorted = [whole, unit, solo, card("d", [RYUJIN])].sort(compareCardsInAlbum).map((c) => c.id);
    // Ryujin, «Yeji, Yuna», Yuna, вся група
    expect(sorted).toEqual(["d", "b", "a", "c"]);
  });

  it("sanitize приймає учасницю лише з юнітів", () => {
    const known = {
      memberIds: new Set(all.flatMap((c) => c.members.map((m) => m.id))),
      albumIds: new Set<string>(),
      tagIds: new Set<string>(),
      hasNoAlbum: true,
      isSolo: false,
    };
    expect(sanitizeGroupPageParams({ memberId: YEJI.id, albumId: null, tagIds: [] }, known).memberId).toBe(YEJI.id);
    expect(sanitizeGroupPageParams({ memberId: RYUJIN.id, albumId: null, tagIds: [] }, known).memberId).toBeNull();
  });
});
