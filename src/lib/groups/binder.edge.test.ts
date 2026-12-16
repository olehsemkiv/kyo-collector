import { describe, expect, it } from "vitest";
import type { GroupCard } from "@/lib/types/card";
import {
  buildAlbumPanel,
  buildAlbumSections,
  buildMemberChips,
  compareCardsInAlbum,
  countStatuses,
  filterByMember,
  parseGroupPageParams,
  sanitizeGroupPageParams,
  type AlbumMeta,
} from "./binder";

const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function card(
  n: number,
  o: { album?: string | null; member?: string | null; caption?: string; status?: GroupCard["status"]; title?: string | null } = {},
): GroupCard {
  return {
    id: uid(n),
    caption: o.caption ?? `c${n}`,
    image_path: "x",
    quantity: 1,
    created_at: "2026-01-01",
    status: o.status ?? "have",
    group: { id: uid(900), name: "G", kind: "group" },
    members: o.member ? [{ id: `m-${o.member}`, name: o.member }] : [],
    album_title: o.title ?? null,
    album_id: o.album ?? null,
    tag_ids: [],
  };
}
const meta = (id: string, year: number | null, date: string | null = null): AlbumMeta => ({
  id,
  title: id,
  year,
  release_date: date,
  cover_path: null,
});
const known = (o: Partial<Parameters<typeof sanitizeGroupPageParams>[1]> = {}) => ({
  memberIds: new Set<string>(),
  albumIds: new Set<string>(),
  tagIds: new Set<string>(),
  hasNoAlbum: false,
  isSolo: false,
  ...o,
});

describe("parseGroupPageParams edge", () => {
  it("масив -> перше значення; не-рядок і прототипні ключі -> null", () => {
    expect(parseGroupPageParams({ member: [uid(1), uid(2)] }).memberId).toBe(uid(1));
    expect(parseGroupPageParams({ member: ["x", uid(2)] }).memberId).toBeNull();
    expect(parseGroupPageParams({ member: [] }).memberId).toBeNull();
    expect(parseGroupPageParams({ member: undefined }).memberId).toBeNull();
    expect(parseGroupPageParams(Object.create({ member: uid(1) }))).toEqual({ memberId: null, albumId: null, tagIds: [] });
  });
  it("порожній рядок, пробіли, SQL/XSS-сміття, none з пробілом", () => {
    for (const s of ["", " ", `${uid(1)} `, "' or 1=1 --", "<script>", " none", "none "]) {
      expect(parseGroupPageParams({ member: s, album: s })).toEqual({ memberId: null, albumId: null, tagIds: [] });
    }
  });
});

describe("sanitizeGroupPageParams edge", () => {
  it("порожні дані скидають усе, none без «Інше» -> null", () => {
    expect(sanitizeGroupPageParams({ memberId: uid(1), albumId: uid(2), tagIds: [] }, known())).toEqual({
      memberId: null,
      albumId: null,
      tagIds: [],
    });
    expect(sanitizeGroupPageParams({ memberId: null, albumId: "none", tagIds: [] }, known())).toEqual({
      memberId: null,
      albumId: null,
      tagIds: [],
    });
  });
  it("none залишається, коли є картки без альбому", () => {
    expect(sanitizeGroupPageParams({ memberId: null, albumId: "none", tagIds: [] }, known({ hasNoAlbum: true })).albumId).toBe("none");
  });
  it("соло ігнорує member, альбом лишається", () => {
    const k = known({ isSolo: true, memberIds: new Set([uid(1)]), albumIds: new Set([uid(2)]) });
    expect(sanitizeGroupPageParams({ memberId: uid(1), albumId: uid(2), tagIds: [] }, k)).toEqual({ memberId: null, albumId: uid(2), tagIds: [] });
  });
  it("невідомі id скидаються незалежно один від одного", () => {
    const k = known({ memberIds: new Set([uid(1)]) });
    expect(sanitizeGroupPageParams({ memberId: uid(1), albumId: uid(5), tagIds: [] }, k)).toEqual({ memberId: uid(1), albumId: null, tagIds: [] });
  });
});

describe("filterByMember / countStatuses edge", () => {
  it("порожній масив", () => {
    expect(filterByMember([], uid(1))).toEqual([]);
    expect(countStatuses([])).toEqual({ have: 0, shipping: 0 });
  });
  it("картка «Уся група» не потрапляє у фільтр учасниці; wishlist не рахується", () => {
    const cs = [card(1, { member: "A" }), card(2), card(3, { member: "A", status: "wishlist" as GroupCard["status"] })];
    expect(filterByMember(cs, "m-A").map((c) => c.id)).toEqual([uid(1), uid(3)]);
    expect(filterByMember(cs, "m-zzz")).toEqual([]);
    expect(countStatuses(cs)).toEqual({ have: 2, shipping: 0 });
  });
  it("shipping окремо", () => {
    expect(countStatuses([card(1, { status: "shipping" }), card(2, { status: "shipping" }), card(3)])).toEqual({
      have: 1,
      shipping: 2,
    });
  });
});

describe("compareCardsInAlbum edge", () => {
  it("без учасниці в кінці; тай-брейк caption, потім id; не мутує порівнянням", () => {
    const a = card(2, { member: "Ліа", caption: "б" });
    const b = card(1, { member: "Ліа", caption: "б" });
    const c = card(3);
    const d = card(4, { member: "Аня", caption: "я" });
    expect([a, c, b, d].sort(compareCardsInAlbum).map((x) => x.id)).toEqual([uid(4), uid(1), uid(2), uid(3)]);
    expect(compareCardsInAlbum(a, a)).toBe(0);
  });
});

describe("buildAlbumSections edge", () => {
  it("порожні картки -> порожній список", () => {
    expect(buildAlbumSections([], new Map())).toEqual([]);
  });
  it("лише «Інше»", () => {
    const s = buildAlbumSections([card(1), card(2, { status: "shipping" })], new Map());
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ key: "none", album: null, have: 1, shipping: 1 });
  });
  it("«Інше» перша навіть коли альбоми без року/дати", () => {
    const m = new Map([[uid(10), meta(uid(10), null)]]);
    const s = buildAlbumSections([card(1), card(2, { album: uid(10) })], m);
    expect(s.map((x) => x.key)).toEqual(["none", uid(10)]);
  });
  it("альбоми без дати/року: новіші спочатку, без року в кінці, тай-брейк за датою", () => {
    const m = new Map([
      [uid(10), meta(uid(10), null)],
      [uid(11), meta(uid(11), 2024, "2024-01-01")],
      [uid(12), meta(uid(12), 2024, "2024-06-01")],
      [uid(13), meta(uid(13), 2024)],
      [uid(14), meta(uid(14), 2025)],
    ]);
    const cs = [10, 11, 12, 13, 14].map((n) => card(n, { album: uid(n) }));
    expect(buildAlbumSections(cs, m).map((x) => x.key)).toEqual([uid(14), uid(12), uid(11), uid(13), uid(10)]);
  });
  it("альбому немає в метаданих -> fallback на назву з картки / «Без назви»", () => {
    const s = buildAlbumSections([card(1, { album: uid(20), title: "Old" }), card(2, { album: uid(21) })], new Map());
    const byKey = Object.fromEntries(s.map((x) => [x.key, x.album?.title]));
    expect(byKey[uid(20)]).toBe("Old");
    expect(byKey[uid(21)]).toBe("Без назви");
  });
  it("сума карток у секціях = вхід (нічого не губиться)", () => {
    const m = new Map([[uid(10), meta(uid(10), 2024)]]);
    const cs = [card(1, { album: uid(10) }), card(2), card(3, { album: uid(99) })];
    expect(buildAlbumSections(cs, m).reduce((n, s) => n + s.cards.length, 0)).toBe(3);
  });
});

describe("buildAlbumPanel edge", () => {
  it("порожні дані", () => {
    expect(buildAlbumPanel([], [], new Map())).toEqual([]);
  });
  it("фільтр без карток -> усі dimmed з нулями; «Інше» лишається", () => {
    const m = new Map([[uid(10), meta(uid(10), 2024)]]);
    const all = [card(1, { album: uid(10) }), card(2)];
    const p = buildAlbumPanel(all, [], m);
    expect(p.map((x) => [x.key, x.dimmed, x.have])).toEqual([["none", true, 0], [uid(10), true, 0]]);
  });
  it("«Інше» відсутня, якщо таких карток немає у всьому гурті", () => {
    const m = new Map([[uid(10), meta(uid(10), 2024)]]);
    expect(buildAlbumPanel([card(1, { album: uid(10) })], [card(1, { album: uid(10) })], m).map((x) => x.key)).toEqual([uid(10)]);
  });
});

describe("buildMemberChips edge", () => {
  it("порожні картки / лише «Уся група» -> без чипів", () => {
    expect(buildMemberChips([], [])).toEqual([]);
    expect(buildMemberChips([card(1)], [])).toEqual([]);
  });
  it("нема фото в списку учасниць -> null; shipping/wishlist не додають have", () => {
    const chips = buildMemberChips(
      [card(1, { member: "A", status: "shipping" }), card(2, { member: "A" }), card(3, { member: "A" })],
      [],
    );
    expect(chips).toEqual([{ id: "m-A", name: "A", photo_path: null, have: 2 }]);
  });
  it("порядок за іменем uk, учасниця лише з shipping теж є чипом з have 0", () => {
    const chips = buildMemberChips(
      [card(1, { member: "Ґа", status: "shipping" }), card(2, { member: "Аня" }), card(3, { member: "Біа" })],
      [{ id: "m-Аня", photo_path: "p" }],
    );
    expect(chips.map((c) => c.name)).toEqual(["Аня", "Біа", "Ґа"]);
    expect(chips[0].photo_path).toBe("p");
    expect(chips[2].have).toBe(0);
  });
});
