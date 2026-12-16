import { describe, expect, it } from "vitest";
import {
  addCards,
  addSection,
  emptyState,
  fillFromAlbum,
  isDirty,
  moveCardTo,
  moveSection,
  removeSection,
  sectionsFromGroupAlbums,
  setDescription,
  setTitle,
  toPayload,
  totalCards,
  type AlbumRef,
  type EditorState,
  type PickedCard,
} from "./editor-state";

const card = (id: string, caption = id, member: string | null = null): PickedCard => ({
  id,
  caption,
  image_path: "p",
  member_ids: member ? [member] : [],
  member_names: member,
});
const many = (n: number, p = "c") => Array.from({ length: n }, (_, i) => card(`${p}${i}`));
const keys = () => {
  let n = 0;
  return () => `k${++n}`;
};
const three = (): EditorState => {
  let s = emptyState();
  for (const k of ["a", "b", "c"]) s = addSection(s, k, k.toUpperCase());
  return s;
};
const alb = (id: string, year: number | null, date: string | null = null, title = id): AlbumRef => ({
  id,
  title,
  year,
  release_date: date,
});

describe("editor-state: межі", () => {
  it("moveSection: середній розділ і перший вниз / останній вгору", () => {
    const s = three();
    expect(moveSection(s, "a", 1).sections.map((x) => x.key)).toEqual(["b", "a", "c"]);
    expect(moveSection(s, "c", -1).sections.map((x) => x.key)).toEqual(["a", "c", "b"]);
    expect(moveSection(s, "a", -1)).toBe(s);
    expect(moveSection(s, "c", 1)).toBe(s);
  });
  it("moveCardTo: неіснуюча картка / розділ -> той самий стан", () => {
    const s = addCards(three(), "a", many(2)).state;
    expect(moveCardTo(s, "nope", "a", 1)).toBe(s);
    expect(moveCardTo(s, "c0", "zzz", 1)).toBe(s);
  });
  it("removeSection разом з картками звільняє їх для інших розділів", () => {
    let s = addCards(three(), "a", many(3)).state;
    expect(totalCards(s)).toBe(3);
    s = removeSection(s, "a");
    expect(totalCards(s)).toBe(0);
    const r = addCards(s, "b", many(3));
    expect(r.skipped).toEqual({ elsewhere: 0, limit: 0 });
    expect(r.state.sections.find((x) => x.key === "b")!.cards).toHaveLength(3);
  });
  it("removeSection неіснуючого ключа не ламає стан", () => {
    expect(removeSection(three(), "zzz").sections).toHaveLength(3);
  });
});

describe("addCards: дублі й ліміти", () => {
  it("дублі у вхідному списку додаються один раз і не рахуються пропущеними", () => {
    const r = addCards(three(), "a", [card("1"), card("1"), card("2")]);
    expect(r.state.sections[0].cards.map((c) => c.id)).toEqual(["1", "2"]);
    expect(r.skipped).toEqual({ elsewhere: 0, limit: 0 });
  });
  it("рівно 100 у розділі — без пропусків; 101-ша — limit", () => {
    expect(addCards(three(), "a", many(100)).skipped.limit).toBe(0);
    const full = addCards(three(), "a", many(100)).state;
    const r = addCards(full, "a", [card("extra")]);
    expect(r.skipped.limit).toBe(1);
    expect(r.state).toBe(full);
  });
  it("часткове заповнення: 95 + 10 -> 5 додано, 5 limit", () => {
    const s = addCards(three(), "a", many(95)).state;
    const r = addCards(s, "a", many(10, "n"));
    expect(r.state.sections[0].cards).toHaveLength(100);
    expect(r.skipped.limit).toBe(5);
  });
  it("межа 1000 загалом: 999 + 2 -> 1 додано, 1 limit", () => {
    let s = emptyState();
    for (let i = 0; i < 11; i++) s = addSection(s, `s${i}`, "S");
    for (let i = 0; i < 9; i++) s = addCards(s, `s${i}`, many(100, `x${i}-`)).state;
    s = addCards(s, "s9", many(99, "y")).state;
    expect(totalCards(s)).toBe(999);
    const r = addCards(s, "s10", [card("p"), card("q")]);
    expect(r.skipped.limit).toBe(1);
    expect(totalCards(r.state)).toBe(1000);
  });
  it("неіснуючий розділ — без змін", () => {
    const s = three();
    expect(addCards(s, "zzz", many(2)).state).toBe(s);
  });
  it("порожній вхід повертає той самий стан", () => {
    const s = three();
    expect(addCards(s, "a", []).state).toBe(s);
  });
});

describe("fillFromAlbum: порядок і назва", () => {
  it("картки: учасниця (uk) -> підпис; «Уся група» в кінці", () => {
    const r = fillFromAlbum(three(), "a", { id: "al", title: "T" }, [
      card("1", "z", null),
      card("2", "b", "Юна"),
      card("3", "a", "Юна"),
      card("4", "a", "Арін"),
    ]);
    expect(r.state.sections[0].cards.map((c) => c.id)).toEqual(["4", "3", "2", "1"]);
  });
  it("довга назва альбому обрізається до 100 символів", () => {
    const r = fillFromAlbum(addSection(emptyState(), "e", ""), "e", { id: "al", title: "я".repeat(150) }, [card("1")]);
    expect([...r.state.sections[0].title]).toHaveLength(100);
  });
  it("неіснуючий розділ — стан не змінюється", () => {
    const s = three();
    expect(fillFromAlbum(s, "zzz", { id: "al", title: "T" }, [card("1")]).state).toBe(s);
  });
});

describe("sectionsFromGroupAlbums", () => {
  it("однаковий рік: датований раніше, потім пізніший, потім без дати", () => {
    const albums = [alb("nd", 2022), alb("late", 2022, "2022-09-01"), alb("early", 2022, "2022-03-01")];
    const by = new Map(albums.map((a) => [a.id, [card(`c-${a.id}`)]]));
    const r = sectionsFromGroupAlbums(emptyState(), albums, by, keys());
    expect(r.state.sections.map((s) => s.albumId)).toEqual(["early", "late", "nd"]);
  });
  it("новий розділ додається в кінець наявних і не змінює вхідний стан", () => {
    const s = three();
    const r = sectionsFromGroupAlbums(s, [alb("x", 2020)], new Map([["x", [card("1")]]]), keys());
    expect(r.state.sections.map((x) => x.key)).toEqual(["a", "b", "c", "k1"]);
    expect(s.sections).toHaveLength(3);
  });
  it("порожній список альбомів", () => {
    const r = sectionsFromGroupAlbums(three(), [], new Map(), keys());
    expect(r.created).toBe(0);
  });
});

describe("toPayload / isDirty", () => {
  it("toPayload нормалізує рядки (trim)", () => {
    let s = setTitle(emptyState(), "  T  ");
    s = setDescription(s, " d ");
    s = addSection(s, "a", "  A  ");
    const p = toPayload(s);
    expect(p.title).toBe("T");
    expect(p.description).toBe("d");
    expect(p.sections[0].title).toBe("A");
  });
  it("isDirty: зміна лише пробілів — не зміна", () => {
    const init = setTitle(emptyState(), "A");
    expect(isDirty(init, setTitle(init, " A "))).toBe(false);
  });
  it("fillFromAlbum: нічого не додано — назва й альбом не змінюються", () => {
    let s = addSection(emptyState(), "a", "");
    s = addSection(s, "b", "B");
    s = addCards(s, "b", [card("1")]).state;
    const r = fillFromAlbum(s, "a", { id: "al", title: "T" }, [card("1")]);
    expect(r.state).toBe(s);
    expect(r.skipped.elsewhere).toBe(1);
  });
  it("isDirty: зміна назви true, повернення назви false", () => {
    const init = setTitle(emptyState(), "A");
    expect(isDirty(init, setTitle(init, "B"))).toBe(true);
    expect(isDirty(init, setTitle(setTitle(init, "B"), "A"))).toBe(false);
  });
  it("isDirty: додали і прибрали картку -> false; зміна порядку карток -> true", () => {
    const base = addCards(three(), "a", many(2)).state;
    const added = addCards(base, "a", [card("n")]).state;
    expect(isDirty(base, added)).toBe(true);
    expect(isDirty(base, moveCardTo(base, "c0", "a", 1))).toBe(true);
    expect(isDirty(base, moveCardTo(moveCardTo(base, "c0", "a", 1), "c0", "a", 0))).toBe(false);
  });
});
