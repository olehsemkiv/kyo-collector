import { describe, expect, it } from "vitest";
import {
  addCards,
  addSection,
  compareAlbumsOldestFirst,
  emptyState,
  fillFromAlbum,
  initialFromDetail,
  isDirty,
  moveCardTo,
  moveSection,
  removeCard,
  removeSection,
  renameSection,
  sectionsFromGroupAlbums,
  sortAlbumCards,
  toPayload,
  type AlbumRef,
  type EditorState,
  type PickedCard,
} from "./editor-state";
import type { TemplateItem } from "@/lib/types/template";

const card = (id: string, caption = id, member: string | null = null): PickedCard => ({
  id,
  caption,
  image_path: "p",
  member_ids: member ? [member] : [],
  member_names: member,
});
const gen = () => {
  let n = 0;
  return () => `k${++n}`;
};
const base = (): EditorState => {
  let s = emptyState();
  s = addSection(s, "a", "A");
  s = addSection(s, "b", "B");
  return s;
};
const ids = (s: EditorState, key: string) => s.sections.find((x) => x.key === key)!.cards.map((c) => c.id);
const album = (id: string, year: number | null, release_date: string | null = null, title = id): AlbumRef => ({
  id,
  title,
  year,
  release_date,
});

describe("розділи", () => {
  it("moveSection на межах нічого не змінює", () => {
    const s = base();
    expect(moveSection(s, "a", -1)).toBe(s);
    expect(moveSection(s, "b", 1)).toBe(s);
    expect(moveSection(s, "a", 1).sections.map((x) => x.key)).toEqual(["b", "a"]);
    expect(moveSection(s, "zzz", 1)).toBe(s);
  });
  it("перейменування й видалення", () => {
    const s = renameSection(base(), "a", "X");
    expect(s.sections[0].title).toBe("X");
    expect(removeSection(s, "a").sections.map((x) => x.key)).toEqual(["b"]);
  });
  it("ліміт 50 розділів", () => {
    let s = emptyState();
    for (let i = 0; i < 55; i++) s = addSection(s, `k${i}`);
    expect(s.sections).toHaveLength(50);
  });
});

describe("addCards", () => {
  it("пропускає картки з інших розділів і повертає skipped", () => {
    let s = addCards(base(), "a", [card("1"), card("2")]).state;
    const r = addCards(s, "b", [card("2"), card("3")]);
    expect(ids(r.state, "b")).toEqual(["3"]);
    expect(r.skipped).toEqual({ elsewhere: 1, limit: 0 });
    s = r.state;
    // повтор у тому ж розділі — мовчки
    expect(addCards(s, "b", [card("3")]).skipped).toEqual({ elsewhere: 0, limit: 0 });
  });
  it("ліміт 100 у розділі обрізає й повідомляє", () => {
    const many = Array.from({ length: 105 }, (_, i) => card(`c${i}`));
    const r = addCards(base(), "a", many);
    expect(ids(r.state, "a")).toHaveLength(100);
    expect(r.skipped.limit).toBe(5);
  });
  it("ліміт 1000 загалом", () => {
    let s = emptyState();
    for (let i = 0; i < 11; i++) s = addSection(s, `s${i}`);
    for (let i = 0; i < 10; i++) {
      s = addCards(s, `s${i}`, Array.from({ length: 100 }, (_, j) => card(`c${i}-${j}`))).state;
    }
    const r = addCards(s, "s10", [card("x")]);
    expect(r.skipped.limit).toBe(1);
    expect(ids(r.state, "s10")).toEqual([]);
  });
});

describe("картки: порядок", () => {
  it("moveCardTo: у межах розділу вперед/назад/на те саме місце", () => {
    const s = addCards(base(), "a", [card("1"), card("2"), card("3")]).state;
    expect(ids(moveCardTo(s, "1", "a", 1), "a")).toEqual(["2", "1", "3"]);
    expect(ids(moveCardTo(s, "1", "a", 2), "a")).toEqual(["2", "3", "1"]);
    expect(ids(moveCardTo(s, "3", "a", 0), "a")).toEqual(["3", "1", "2"]);
    expect(moveCardTo(s, "2", "a", 1)).toBe(s);
  });
  it("moveCardTo: між розділами, у порожній, індекс обрізається", () => {
    const s = addCards(base(), "a", [card("1"), card("2"), card("3")]).state;
    const m = moveCardTo(s, "2", "b", 0);
    expect(ids(m, "a")).toEqual(["1", "3"]);
    expect(ids(m, "b")).toEqual(["2"]);
    const m2 = moveCardTo(m, "1", "b", 99);
    expect(ids(m2, "b")).toEqual(["2", "1"]);
    expect(ids(moveCardTo(m2, "3", "b", 1), "b")).toEqual(["2", "3", "1"]);
    expect(ids(moveCardTo(s, "1", "b", -5), "b")).toEqual(["1"]);
  });
  it("moveCardTo: повний цільовий розділ не приймає, невідоме -> без змін", () => {
    const full = Array.from({ length: 100 }, (_, i) => card(`f${i}`));
    let s = addCards(base(), "b", full).state;
    s = addCards(s, "a", [card("x")]).state;
    expect(moveCardTo(s, "x", "b", 0)).toBe(s);
    expect(ids(moveCardTo(s, "f0", "b", 5), "b")[5]).toBe("f0");
    expect(moveCardTo(s, "nope", "a", 0)).toBe(s);
    expect(moveCardTo(s, "x", "nope", 0)).toBe(s);
  });
  it("moveCardTo: toPayload дає правильні card_ids", () => {
    const s = addCards(base(), "a", [card("1"), card("2")]).state;
    const p = toPayload(moveCardTo(s, "1", "b", 0));
    expect(p.sections.map((x) => x.card_ids)).toEqual([["2"], ["1"]]);
  });
  it("removeCard", () => {
    const s = addCards(base(), "a", [card("1"), card("2"), card("3")]).state;
    expect(ids(removeCard(s, "a", "2"), "a")).toEqual(["1", "3"]);
  });
});

describe("sortAlbumCards", () => {
  it("учасниці uk, «Уся група» в кінці, потім підпис", () => {
    const sorted = sortAlbumCards([
      card("1", "Ver 1", null),
      card("2", "B", "Єн"),
      card("3", "A", "Дан"),
      card("4", "A", "Єн"),
    ]);
    expect(sorted.map((c) => c.id)).toEqual(["3", "4", "2", "1"]);
  });
});

describe("fillFromAlbum", () => {
  it("назва лише для порожньої, записує albumId, пропускає дублі", () => {
    let s = addCards(base(), "b", [card("1")]).state;
    s = renameSection(s, "a", " ");
    const r = fillFromAlbum(s, "a", { id: "alb", title: "Eleven" }, [card("1"), card("2", "x", "Z")]);
    expect(r.state.sections[0].title).toBe("Eleven");
    expect(r.state.sections[0].albumId).toBe("alb");
    expect(r.skipped.elsewhere).toBe(1);
    const named = fillFromAlbum(base(), "a", { id: "alb", title: "Eleven" }, [card("9")]);
    expect(named.state.sections[0].title).toBe("A");
  });
});

describe("sectionsFromGroupAlbums", () => {
  it("від старіших до новіших, без року в кінці, пропускає порожні альбоми", () => {
    const albums = [
      album("none", null),
      album("y23", 2023),
      album("y22b", 2022, "2022-08-01"),
      album("y22a", 2022, "2022-04-01"),
      album("empty", 2021),
    ];
    const by = new Map<string, PickedCard[]>(
      ["none", "y23", "y22b", "y22a"].map((a) => [a, [card(`c-${a}`)]]),
    );
    const r = sectionsFromGroupAlbums(emptyState(), albums, by, gen());
    expect(r.state.sections.map((s) => s.albumId)).toEqual(["y22a", "y22b", "y23", "none"]);
    expect(r.created).toBe(4);
  });
  it("дата в межах року: без дати — після датованих; не створює розділ, якщо всі картки вже є", () => {
    expect(compareAlbumsOldestFirst(album("a", 2022, null), album("b", 2022, "2022-01-01"))).toBeGreaterThan(0);
    const s0 = addCards(addSection(emptyState(), "x", "X"), "x", [card("1")]).state;
    const r = sectionsFromGroupAlbums(s0, [album("a", 2020)], new Map([["a", [card("1")]]]), gen());
    expect(r.state.sections).toHaveLength(1);
    expect(r.skipped.elsewhere).toBe(1);
    expect(r.created).toBe(0);
  });
  it("ліміт 50 розділів", () => {
    const albums = Array.from({ length: 52 }, (_, i) => album(`a${i}`, 2000 + (i % 30), null, `a${i}`));
    const by = new Map(albums.map((a) => [a.id, [card(`c-${a.id}`)]]));
    const r = sectionsFromGroupAlbums(emptyState(), albums, by, gen());
    expect(r.state.sections).toHaveLength(50);
    expect(r.skipped.limit).toBe(2);
  });
});

describe("payload, dirty, initial", () => {
  it("toPayload зберігає порядок", () => {
    let s = addCards(base(), "a", [card("1"), card("2")]).state;
    s = moveSection(s, "a", 1);
    expect(toPayload(s).sections.map((x) => x.title)).toEqual(["B", "A"]);
    expect(toPayload(s).sections[1].card_ids).toEqual(["1", "2"]);
  });
  it("isDirty: ↑ і ↓ назад -> false", () => {
    const s = base();
    expect(isDirty(s, moveSection(s, "a", 1))).toBe(true);
    expect(isDirty(s, moveSection(moveSection(s, "a", 1), "a", -1))).toBe(false);
  });
  it("initialFromDetail відновлює порядок і відкидає відсутні картки", () => {
    const item = (section_id: string, position: number, card_id: string) =>
      ({ section_id, position, card_id, caption: card_id, image_path: "p", member_id: null, member_name: null }) as TemplateItem;
    const st = initialFromDetail(
      {
        title: "T",
        description: null,
        sections: [
          { id: "s2", title: "Два", position: 2, album: null },
          { id: "s1", title: "Один", position: 1, album: { id: "al", title: "x", year: null, cover_path: null } },
        ],
      },
      [item("s1", 2, "b"), item("s1", 1, "a"), item("s2", 1, "c"), item("ghost", 1, "z")],
      gen(),
    );
    expect(st.description).toBe("");
    expect(st.sections.map((s) => s.title)).toEqual(["Один", "Два"]);
    expect(st.sections[0].albumId).toBe("al");
    expect(st.sections[0].cards.map((c) => c.id)).toEqual(["a", "b"]);
  });
});
