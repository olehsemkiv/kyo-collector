import { describe, expect, it } from "vitest";
import { albumItems, bucketSlices, sortStatItems, type AlbumStatRow, type StatItem } from "./slices";

const mk = (key: string, cards: number, year: number | null, releaseDate: string | null, label = key): StatItem => ({
  key,
  label,
  cards,
  copies: cards,
  kind: "item",
  year,
  releaseDate,
});

describe("sortStatItems: альбоми одного року за датою релізу", () => {
  it("кількість карток важливіша за дату", () => {
    const s = sortStatItems([mk("new", 1, 2022, "2022-11-01"), mk("old", 5, 2022, "2022-03-12")]);
    expect(s.map((i) => i.key)).toEqual(["old", "new"]);
  });
  it("рівні картки: рік desc, потім дата desc, без дати в кінці року, без року останні", () => {
    const s = sortStatItems([
      mk("noyear", 2, null, null),
      mk("y22nodate", 2, 2022, null),
      mk("y22mar", 2, 2022, "2022-03-12"),
      mk("y23", 2, 2023, null),
      mk("y22nov", 2, 2022, "2022-11-01"),
    ]);
    expect(s.map((i) => i.key)).toEqual(["y23", "y22nov", "y22mar", "y22nodate", "noyear"]);
  });
  it("однакові рік і дата: за назвою (uk), далі за key", () => {
    const s = sortStatItems([
      mk("2", 1, 2022, "2022-03-12", "Бета"),
      mk("1", 1, 2022, "2022-03-12", "Альфа"),
      mk("b", 1, 2022, null, "Same"),
      mk("a", 1, 2022, null, "Same"),
    ]);
    expect(s.map((i) => i.key)).toEqual(["1", "2", "a", "b"]);
  });
  it("releaseDate undefined = null; вхід не мутується", () => {
    const input = [mk("a", 1, 2022, null), { ...mk("b", 1, 2022, "2022-01-01") }];
    const copy = [...input];
    const s = sortStatItems(input);
    expect(s.map((i) => i.key)).toEqual(["b", "a"]);
    expect(input).toEqual(copy);
  });
  it("«Інші» та «Без альбому» лишаються в кінці незалежно від дат", () => {
    const none: StatItem = { key: "none", label: "Без", cards: 99, copies: 99, kind: "none" };
    const other: StatItem = { key: "other", label: "Інші", cards: 50, copies: 50, kind: "other" };
    const s = sortStatItems([none, other, mk("a", 1, 2022, "2022-01-01")]);
    expect(s.map((i) => i.key)).toEqual(["a", "other", "none"]);
  });
});

describe("albumItems: release_date", () => {
  const row = (id: string, year: number | null, rd: string | null | undefined): AlbumStatRow => ({
    group_id: "g",
    group_name: "G",
    album_id: id,
    album_title: id.toUpperCase(),
    album_year: year,
    album_release_date: rd,
    cards: 2,
    copies: 2,
  });
  it("підпис лише з роком, дата йде в releaseDate", () => {
    const [it0] = albumItems([row("a", 2022, "2022-03-12")], "g");
    expect(it0.label).toBe("A · 2022");
    expect(it0.releaseDate).toBe("2022-03-12");
  });
  it("відсутнє поле (старий view) -> null", () => {
    const [it0] = albumItems([row("a", 2022, undefined)], "g");
    expect(it0.releaseDate).toBeNull();
  });
  it("без року: підпис без «·»", () => {
    expect(albumItems([row("a", null, null)], "g")[0].label).toBe("A");
  });
  it("bucketSlices тримає порядок дат при рівних картках", () => {
    const rows = [row("a", 2022, "2022-03-12"), row("b", 2022, "2022-11-01"), row("c", 2022, null)];
    const out = bucketSlices(albumItems(rows, "g"));
    expect(out.map((i) => i.key)).toEqual(["b", "a", "c"]);
  });
});
