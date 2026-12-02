import { describe, expect, it } from "vitest";
import { compareAlbumsByRelease, albumYearLabel } from "./album-date";
import { cardSubtitle } from "./display";
import { catalogErrorMessage, catalogImageErrorMessage } from "./errors";
import {
  catalogObjectPath,
  catalogPublicUrl,
  isCatalogPath,
  isOwnCatalogPath,
} from "./images";
import { validateAlbumInput, validateGroupKind } from "./validation";

const UID = "11111111-1111-4111-8111-111111111111";
const OTHER = "33333333-3333-4333-8333-333333333333";
const FID = "22222222-2222-4222-8222-222222222222";

const al = (id: string, year: number | null, release_date: string | null, title = id) => ({
  id,
  title,
  year,
  release_date,
});

describe("compareAlbumsByRelease: граничні випадки", () => {
  it("рік переважає дату: 2023 без дати вище за 2022-12-31", () => {
    expect(compareAlbumsByRelease(al("a", 2023, null), al("b", 2022, "2022-12-31"))).toBeLessThan(0);
  });
  it("дата в межах року: пізніша вище, а будь-яка дата вище за відсутню", () => {
    expect(compareAlbumsByRelease(al("a", 2022, "2022-01-01"), al("b", 2022, null))).toBeLessThan(0);
    expect(compareAlbumsByRelease(al("a", 2022, null), al("b", 2022, "2022-01-01"))).toBeGreaterThan(0);
    expect(
      compareAlbumsByRelease(al("a", 2022, "2022-11-01"), al("b", 2022, "2022-03-12")),
    ).toBeLessThan(0);
  });
  it("без року завжди в кінці, навіть якщо є дата", () => {
    expect(compareAlbumsByRelease(al("a", null, "2022-05-05"), al("b", 1990, null))).toBeGreaterThan(0);
    expect(compareAlbumsByRelease(al("b", 1990, null), al("a", null, "2022-05-05"))).toBeLessThan(0);
  });
  it("два без року: за датою/назвою, не NaN", () => {
    const r = compareAlbumsByRelease(al("a", null, null, "Б"), al("b", null, null, "А"));
    expect(r).toBeGreaterThan(0);
    expect(compareAlbumsByRelease(al("a", null, null), al("a", null, null))).toBe(0);
  });
  it("антисиметрія й стабільність на повному наборі", () => {
    const list = [
      al("1", 2022, null, "Z"),
      al("2", 2022, "2022-11-01"),
      al("3", 2022, "2022-03-12"),
      al("4", 2023, null),
      al("5", null, null),
      al("6", 2022, null, "A"),
      al("7", null, null, "A"),
    ];
    for (const x of list)
      for (const y of list)
        expect(Math.sign(compareAlbumsByRelease(x, y)) + 0).toBe(-Math.sign(compareAlbumsByRelease(y, x)) + 0);
    const fwd = [...list].sort(compareAlbumsByRelease).map((i) => i.id);
    const rev = [...list].reverse().sort(compareAlbumsByRelease).map((i) => i.id);
    expect(fwd).toEqual(rev);
    expect(fwd).toEqual(["4", "2", "3", "6", "1", "5", "7"]);
  });
  it("release_date undefined трактується як null", () => {
    const a = { id: "a", title: "A", year: 2022 };
    expect(compareAlbumsByRelease(a, al("b", 2022, "2022-01-01"))).toBeGreaterThan(0);
  });
  it("albumYearLabel: рік 0 не губиться як falsy не потрібен, але null -> порожньо", () => {
    expect(albumYearLabel({ year: 1990 })).toBe("1990");
    expect(albumYearLabel({ year: null })).toBe("");
  });
});

describe("validateAlbumInput: дата проти року", () => {
  const v = (year: string, releaseDate?: string, title = "X") =>
    validateAlbumInput({ title, year, releaseDate });

  it("дата іншого року -> errors.releaseDate і немає data", () => {
    const r = v("2021", "2022-03-12");
    expect(r).toEqual({ ok: false, errors: { releaseDate: "Рік не збігається з датою" } });
  });
  it("дата 31.12 vs наступний рік та 01.01 vs попередній", () => {
    expect(v("2023", "2022-12-31").ok).toBe(false);
    expect(v("2021", "2022-01-01").ok).toBe(false);
    expect(v("2022", "2022-12-31").ok).toBe(true);
    expect(v("2022", "2022-01-01").ok).toBe(true);
  });
  it("межі 1990-01-01 та 2100-12-31 дозволені, поза ними ні", () => {
    expect(v("", "1990-01-01")).toMatchObject({ ok: true, data: { year: 1990 } });
    expect(v("", "2100-12-31")).toMatchObject({ ok: true, data: { year: 2100 } });
    expect(v("", "1989-12-31").ok).toBe(false);
    expect(v("", "2101-01-01").ok).toBe(false);
  });
  it("некоректний рік + коректна дата: лише помилка року, дата не втрачає формат", () => {
    const r = v("abc", "2022-03-12");
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.year).toBeDefined();
      expect(r.errors.releaseDate).toBeUndefined();
    }
  });
  it("коректний рік + некоректна дата: лише помилка дати", () => {
    const r = v("2022", "2022-02-30");
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.releaseDate).toBeDefined();
      expect(r.errors.year).toBeUndefined();
    }
  });
  it("помилки назви й дати накопичуються", () => {
    const r = v("2021", "2022-03-12", "   ");
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.errors.title).toBeDefined();
      expect(r.errors.releaseDate).toBeDefined();
    }
  });
  it.each([
    "2022-3-12",
    "2022/03/12",
    "12.03.2022",
    "2022-03-12T00:00:00Z",
    "2022-03-12\n",
    "+2022-03-12",
    "2022-00-10",
    "2022-04-31",
    "2022-03-00",
    "0000-01-01",
  ])("відхиляє формат %j", (d) => {
    // "\n" на кінці обрізається trim -> валідна дата; решта мають падати
    const r = v("", d);
    if (d === "2022-03-12\n") expect(r.ok).toBe(true);
    else expect(r.ok).toBe(false);
  });
  it("пробіли навколо дати обрізаються, у data лежить обрізана", () => {
    expect(v("", "  2022-03-12  ")).toMatchObject({ ok: true, data: { releaseDate: "2022-03-12" } });
  });
  it("дата не підставляє рік, якщо рік заданий некоректно (немає data)", () => {
    expect(v("1800", "2022-03-12").ok).toBe(false);
  });
  it("releaseDate undefined (стара сигнатура) -> null", () => {
    expect(v("2022")).toEqual({ ok: true, data: { title: "X", year: 2022, releaseDate: null } });
  });
  it("2000-02-29 (високосний століття) ok, 2100-02-29 (не високосний) ні", () => {
    expect(v("", "2000-02-29").ok).toBe(true);
    expect(v("", "2100-02-29").ok).toBe(false);
  });
});

describe("validateGroupKind: граничні", () => {
  it.each([" solo", "solo ", "Group", "duo", "null"])("відхиляє %j", (k) => {
    expect(validateGroupKind(k).ok).toBe(false);
  });
});

describe("шляхи зображень каталогу", () => {
  it("чужа папка", () => {
    expect(isOwnCatalogPath(`${OTHER}/${FID}.webp`, UID)).toBe(false);
    expect(isCatalogPath(`${OTHER}/${FID}.webp`)).toBe(true);
  });
  it("не-uuid в імені файлу й у папці", () => {
    expect(isOwnCatalogPath(`${UID}/photo.webp`, UID)).toBe(false);
    expect(isOwnCatalogPath(`${UID}/${FID.slice(0, -1)}.webp`, UID)).toBe(false);
    expect(isOwnCatalogPath(`${UID}/${FID}x.webp`, UID)).toBe(false);
    expect(isOwnCatalogPath("me/abc.webp", "me")).toBe(false);
    expect(isCatalogPath(`not-a-uuid/${FID}.webp`)).toBe(false);
  });
  it("неправильне розширення", () => {
    for (const ext of ["png", "jpeg", "gif", "WEBP", "JPG", "webp.png", "svg", ""]) {
      expect(isOwnCatalogPath(`${UID}/${FID}.${ext}`, UID)).toBe(false);
    }
    expect(isOwnCatalogPath(`${UID}/${FID}`, UID)).toBe(false);
  });
  it("path traversal і службові символи", () => {
    const bad = [
      `${UID}/../${UID}/${FID}.webp`,
      `${UID}/..%2F${FID}.webp`,
      `${UID}/./${FID}.webp`,
      `${UID}//${FID}.webp`,
      `/${UID}/${FID}.webp`,
      `${UID}\\${FID}.webp`,
      `${UID}/${FID}.webp/`,
      `${UID}/${FID}.webp\n`,
      `${UID}/${FID}.webp\0`,
      `${UID}/${FID}.webp?x=1`,
      ` ${UID}/${FID}.webp`,
      `${UID}/${FID}.webp `,
    ];
    for (const p of bad) {
      expect(isOwnCatalogPath(p, UID), JSON.stringify(p)).toBe(false);
      expect(isCatalogPath(p), JSON.stringify(p)).toBe(false);
    }
  });
  it("userId з метасимволами не працює як патерн", () => {
    expect(isOwnCatalogPath(`${UID}/${FID}.webp`, ".*")).toBe(false);
    expect(isOwnCatalogPath(`${UID}/${FID}.webp`, UID.slice(0, 10))).toBe(false);
    const HEX = "abcdef12-1111-4111-8111-111111111111";
    expect(isOwnCatalogPath(`${HEX}/${FID}.webp`, HEX.toUpperCase())).toBe(false);
  });
  it("префікс-колізія: uid, що є початком іншого", () => {
    expect(isOwnCatalogPath(`${UID}0/${FID}.webp`, UID)).toBe(false);
  });
  it("catalogObjectPath: результат проходить isOwnCatalogPath; зайвий mime кидає", () => {
    expect(isOwnCatalogPath(catalogObjectPath(UID, FID, "image/webp"), UID)).toBe(true);
    expect(isOwnCatalogPath(catalogObjectPath(UID, FID, "image/jpeg"), UID)).toBe(true);
    expect(() => catalogObjectPath(UID, FID, "image/webp; charset=x")).toThrow();
    expect(() => catalogObjectPath(UID, FID, "")).toThrow();
  });
  it("catalogPublicUrl: без слеша та з ним однаково", () => {
    const p = `${UID}/${FID}.webp`;
    expect(catalogPublicUrl("https://x.supabase.co", p)).toBe(catalogPublicUrl("https://x.supabase.co/", p));
    expect(catalogPublicUrl("https://x.supabase.co", p)).toBe(
      `https://x.supabase.co/storage/v1/object/public/catalog/${p}`,
    );
  });
});

describe("cardSubtitle: соло без дубля імені", () => {
  it("регістр і пробіли навколо імені учасниці/групи", () => {
    expect(cardSubtitle({ groupName: "IU", memberName: " iu ", albumTitle: "A", groupKind: "solo" })).toBe("IU · A");
    expect(cardSubtitle({ groupName: " IU ", memberName: "IU", groupKind: "solo" })).toBe(" IU ");
  });
  it("кирилиця в різному регістрі", () => {
    expect(cardSubtitle({ groupName: "Айю", memberName: "АЙЮ", groupKind: "solo" })).toBe("Айю");
  });
  it("порожня/пробільна учасниця й undefined пропускаються", () => {
    expect(cardSubtitle({ groupName: "A", memberName: "   " })).toBe("A");
    expect(cardSubtitle({ groupName: "A", memberName: "" })).toBe("A");
    expect(cardSubtitle({ groupName: "A" })).toBe("A");
  });
  it("порожній альбом пропускається", () => {
    expect(cardSubtitle({ groupName: "A", memberName: "B", albumTitle: "" })).toBe("A · B");
  });
  it("імена, що лише містять назву гурту, не вважаються дублем", () => {
    expect(cardSubtitle({ groupName: "IU", memberName: "IU2" })).toBe("IU · IU2");
  });
  it("гурт з учасницею-тезкою: учасниця показується (соло визначає kind)", () => {
    expect(cardSubtitle({ groupName: "Lisa", memberName: "lisa", albumTitle: "X", groupKind: "group" })).toBe(
      "Lisa · lisa · X",
    );
  });
});

describe("catalogErrorMessage: kyo:*", () => {
  const all = [
    ["solo_member_locked", "member", "соло-виконавця"],
    ["solo_many_members", "group", "лише одну учасницю"],
    ["solo_foreign_group_cards", "group", "вся група"],
    ["image_not_own", "album", "Немає прав"],
  ] as const;

  it.each(all)("kyo:%s мапиться незалежно від code", (key, entity, part) => {
    for (const code of [undefined, "23514", "42501", "23503", "23505", "P0001"]) {
      expect(catalogErrorMessage(entity, "update", code, `kyo:${key}`)).toContain(part);
    }
  });
  it("kyo: має пріоритет над кодом 23505 (не «Така група вже існує»)", () => {
    expect(catalogErrorMessage("group", "update", "23505", "kyo:solo_many_members")).not.toMatch(/вже існує/);
  });
  it("невідомий kyo: під час видалення -> загальний текст видалення", () => {
    expect(catalogErrorMessage("group", "delete", "23514", "kyo:wat")).toBe(
      "Не вдалося видалити. Спробуйте ще раз.",
    );
  });
  it("kyo: у delete для відомого ключа теж мапиться (member delete зі соло)", () => {
    expect(catalogErrorMessage("member", "delete", "23514", "kyo:solo_member_locked")).toContain("соло");
  });
  it("порожній ключ і прототипні імена не дають undefined/функцій", () => {
    for (const k of ["kyo:", "kyo:constructor", "kyo:__proto__", "kyo:toString"]) {
      const m = catalogErrorMessage("group", "update", "23514", k);
      expect(typeof m).toBe("string");
      expect(m).toBe("Не вдалося зберегти. Спробуйте ще раз.");
    }
  });
  it("повідомлення без префіксу kyo: ігнорується, працює code", () => {
    expect(catalogErrorMessage("group", "create", "23505", "duplicate key value")).toBe("Така група вже існує");
    expect(catalogErrorMessage("group", "update", "23514", "KYO:solo_many_members")).toBe("Некоректні дані");
    expect(catalogErrorMessage("group", "update", "23514", " kyo:solo_many_members")).toBe("Некоректні дані");
  });
  it("catalogImageErrorMessage", () => {
    expect(catalogImageErrorMessage("42501")).toBe("Немає прав на цю дію");
    expect(catalogImageErrorMessage()).toMatch(/фото/);
    expect(catalogImageErrorMessage("23505")).toMatch(/фото/);
  });
});
