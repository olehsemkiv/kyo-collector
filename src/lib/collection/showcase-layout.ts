import { SHOWCASE_LIMIT } from "./showcase";

/**
 * Розкладка вітрини-сцени. Сцена — `@container`: телефон < @xl (36rem), планшет @xl…@3xl, десктоп ≥ @3xl (48rem).
 * Усі класи — повні літерали (Tailwind генерує лише те, що бачить у вихідному тексті).
 */
export type ShowcaseMode = "solo" | "row" | "grid";

export interface ShowcaseLayout {
  mode: ShowcaseMode;
  /** Клас зовнішнього контейнера (усередині ShowcaseTilt) навколо списків. */
  outerClass: string;
  /** Клас `<ul>` сцени (у режимі grid — список лише з головною). */
  listClass: string;
  /** Клас `<ul>` решти карток (лише grid: горизонтальна стрічка на телефоні); інакше порожній. */
  restListClass: string;
  /** Клас `<li>` головної (першої) картки. */
  heroClass: string;
  /** Клас `<li>` решти карток. */
  itemClass: string;
}

/** `sizes` для фото: головна й решта (фото `unoptimized`, тож лише для коректності). */
export const SHOWCASE_HERO_SIZES =
  "(min-width:1280px) 30vw, (min-width:768px) 35vw, 60vw";
export const SHOWCASE_ITEM_SIZES =
  "(min-width:1280px) 16vw, (min-width:768px) 20vw, 40vw";

/** Режим і колонки за кількістю карток (поза 0..12 затискається). */
export function showcaseLayout(count: number): ShowcaseLayout {
  const n = Math.min(Math.max(Math.trunc(count) || 0, 0), SHOWCASE_LIMIT);

  if (n <= 1) {
    const w = "w-full max-w-[15rem] @xl:max-w-[18rem]";
    return {
      mode: "solo",
      outerClass: "",
      listClass: "flex justify-center",
      restListClass: "",
      heroClass: w,
      itemClass: w,
    };
  }

  if (n <= 4) {
    return {
      mode: "row",
      outerClass: "",
      restListClass: "",
      listClass: "flex flex-wrap items-end justify-center gap-5 @3xl:gap-6",
      heroClass: "w-full max-w-[15rem] @xl:w-[16rem] @xl:max-w-none",
      itemClass: "w-[44%] @xl:w-[12rem]",
    };
  }

  // 5+: на телефоні головна окремо зверху, решта — горизонтальна стрічка зі snap; від @xl обидва <ul>
  // стають display:contents (role="list" явно, бо contents у частини браузерів ховає семантику списку),
  // а <li> лягають у спільну сітку з головною 2×2. Стрічка існує лише < @xl, де падинг сцени p-5 (-mx-5 px-5).
  const cols =
    n === 5
      ? "@3xl:grid-cols-4"
      : n <= 7
        ? "@3xl:grid-cols-5"
        : n <= 9
          ? "@3xl:grid-cols-6"
          : "@3xl:grid-cols-5";
  return {
    mode: "grid",
    outerClass: `flex flex-col gap-5 @xl:grid @xl:gap-5 @3xl:gap-6 @xl:grid-cols-4 ${cols}`,
    listClass: "contents",
    restListClass:
      "flex snap-x snap-mandatory items-start gap-4 overflow-x-auto -mx-5 px-5 pt-3 pb-10 -mb-5 scroll-pl-5 @xl:contents",
    heroClass:
      "w-[68%] self-center @xl:w-auto @xl:self-auto @xl:col-span-2 @xl:row-span-2",
    itemClass: "w-[44%] shrink-0 snap-start @xl:w-auto",
  };
}

const TILT_CYCLE = [-1.5, 1, -0.5, 1.5, -1, 0.5] as const;

/** Нахил картки в градусах: головна −2°, решта за детермінованим циклом (SSR = клієнт). */
export function showcaseTilt(index: number): number {
  if (index <= 0) return -2;
  return TILT_CYCLE[(index - 1) % TILT_CYCLE.length];
}
