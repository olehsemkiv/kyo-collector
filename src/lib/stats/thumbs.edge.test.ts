import { describe, expect, it } from "vitest";
import { bucketSlices, type StatItem } from "./slices";
import { albumCoverMap, groupImageMap, memberPhotoMap, withImages } from "./thumbs";

const item = (key: string, cards = 1, kind: StatItem["kind"] = "item"): StatItem => ({
  key, label: key, cards, copies: cards, kind,
});

describe("withImages: крайові", () => {
  it("порожні вхід і мапа", () => {
    expect(withImages([], new Map())).toEqual([]);
    expect(withImages([item("a")], new Map())[0].imagePath).toBeNull();
  });
  it("«Без альбому» (none) і «Інші» (other) не чіпаються, навіть якщо ключ є в мапі", () => {
    const paths = new Map([["none", "n.webp"], ["other", "o.webp"]]);
    const out = withImages([item("none", 1, "none"), item("other", 1, "other")], paths);
    expect("imagePath" in out[0]).toBe(false);
    expect("imagePath" in out[1]).toBe(false);
  });
  it("зберігає порядок і інші поля", () => {
    const out = withImages([item("b", 5), item("a", 3)], new Map([["a", "a.webp"]]));
    expect(out.map((i) => i.key)).toEqual(["b", "a"]);
    expect(out[1]).toMatchObject({ cards: 3, imagePath: "a.webp" });
  });
  it("після bucketSlices «Інші» агрегує, «Без альбому» лишається останнім без imagePath", () => {
    const items = withImages(
      [item("a", 9), item("b", 8), item("c", 7), item("none", 1, "none")],
      new Map([["a", "a.webp"], ["c", "c.webp"]]),
    );
    const out = bucketSlices(items, { max: 2 });
    expect(out[out.length - 1].kind).toBe("none");
    for (const i of out.filter((x) => x.kind !== "item")) expect("imagePath" in i).toBe(false);
  });
});

describe("мапи: крайові", () => {
  it("порожні вхідні масиви", () => {
    expect(albumCoverMap([]).size).toBe(0);
    expect(memberPhotoMap([]).size).toBe(0);
    expect(groupImageMap([], [], [], []).size).toBe(0);
  });
  it("відсутній id -> get() undefined, withImages дає null", () => {
    const m = albumCoverMap([{ id: "x", cover_path: "c" }]);
    expect(m.get("missing")).toBeUndefined();
    expect(withImages([item("missing")], m)[0].imagePath).toBeNull();
  });
  it("дублікат id: перемагає останній", () => {
    expect(memberPhotoMap([{ id: "m", photo_path: "1" }, { id: "m", photo_path: "2" }]).get("m")).toBe("2");
  });
});
