import { SHOWCASE_LIMIT } from "./showcase";

/**
 * Розкладка компактної вітрини-сцени (до 4 карток). Сцена — `@container`: вузька колонка профілю
 * (22rem) і телефон < @xl (36rem); планшет/широка сцена ≥ @xl.
 * Усі класи — повні літерали (Tailwind генерує лише те, що бачить у вихідному тексті).
 */
export type ShowcaseMode = "solo" | "pair" | "trio" | "quad";

export interface ShowcaseLayout {
  mode: ShowcaseMode;
  /** Клас `<ul>` сцени. */
  listClass: string;
  /** Клас `<li>` головної (першої) картки. */
  heroClass: string;
  /** Клас `<li>` решти карток. */
  itemClass: string;
}

/** `sizes` для фото: головна й решта (фото `unoptimized`, тож лише для коректності). */
export const SHOWCASE_HERO_SIZES = "(min-width:1280px) 14rem, (min-width:768px) 20vw, 45vw";
export const SHOWCASE_ITEM_SIZES = "(min-width:1280px) 11rem, (min-width:768px) 18vw, 45vw";

const WIDE_ROW = "@xl:flex @xl:items-end @xl:justify-center @xl:gap-6";

/** Режим і розкладка за кількістю карток (поза 0..4 затискається). */
export function showcaseLayout(count: number): ShowcaseLayout {
  const n = Math.min(Math.max(Math.trunc(count) || 0, 0), SHOWCASE_LIMIT);

  if (n <= 1) {
    const w = "w-full max-w-[13rem] @xl:max-w-[15rem]";
    return { mode: "solo", listClass: "flex justify-center", heroClass: w, itemClass: w };
  }

  if (n === 2) {
    return {
      mode: "pair",
      listClass: `grid grid-cols-2 gap-4 ${WIDE_ROW}`,
      heroClass: "@xl:w-[15rem]",
      itemClass: "@xl:w-[12rem]",
    };
  }

  if (n === 3) {
    return {
      mode: "trio",
      listClass: `grid grid-cols-2 gap-4 ${WIDE_ROW}`,
      heroClass:
        "col-span-2 w-[62%] justify-self-center @xl:col-auto @xl:w-[14rem] @xl:justify-self-auto",
      itemClass: "@xl:w-[11rem]",
    };
  }

  return {
    mode: "quad",
    listClass: `grid grid-cols-2 gap-4 ${WIDE_ROW}`,
    heroClass: "@xl:w-[13rem]",
    itemClass: "@xl:w-[11rem]",
  };
}

const TILT_CYCLE = [-1.5, 1, -0.5, 1.5, -1, 0.5] as const;

/** Нахил картки в градусах: головна −2°, решта за детермінованим циклом (SSR = клієнт). */
export function showcaseTilt(index: number): number {
  if (index <= 0) return -2;
  return TILT_CYCLE[(index - 1) % TILT_CYCLE.length];
}
