import { cn } from "./cn";

/** Фото ~1/6 ширини колонки на десктопі; зображення `unoptimized`, тож `sizes` лише для коректності. */
export const CARD_TILE_SIZES = "(min-width:1280px) 14vw, (min-width:768px) 18vw, 45vw";

/**
 * Колонки за шириною самої колонки (container queries), а не вікна.
 * - `full` (за замовчуванням): сторінка на всю ширину (профіль, вітрина, темплейт, «Мої гурти»).
 *   2 -> `@sm` 3 -> `@xl` 4 -> `@2xl` 5 -> `@5xl` (1024px) 6. Вікно 1024 дає контейнер ~896px = 5 колонок
 *   (фото ~150px), 6 з'являються від вікна ~1210px.
 * - `aside`: поруч бічна панель (колекція з фільтрами, біндер з панеллю альбомів).
 *   Те саме, але 6 вже від `@3xl` (768px): вікно 1280 дає контейнер ~848px = 6 колонок.
 */
const DENSITY = {
  full: "grid-cols-2 gap-3 @sm:grid-cols-3 @xl:grid-cols-4 @2xl:grid-cols-5 @5xl:grid-cols-6 @5xl:gap-4",
  aside: "grid-cols-2 gap-3 @sm:grid-cols-3 @xl:grid-cols-4 @2xl:grid-cols-5 @3xl:grid-cols-6 @3xl:gap-4",
  /** Темплейт (фідбек №3 п. 1): дрібніші плитки, до 9 у ряд на широкому контейнері (~1152px+). */
  dense:
    "grid-cols-3 gap-2 @xl:grid-cols-4 @2xl:grid-cols-5 @3xl:grid-cols-6 @4xl:grid-cols-7 @5xl:grid-cols-8 @6xl:grid-cols-9 @3xl:gap-3",
} as const;

export type CardGridDensity = keyof typeof DENSITY;

/** Сітка карток. Діти — `<li>`. */
export function CardGrid({
  children,
  className,
  density = "full",
  "aria-label": ariaLabel,
}: {
  children: React.ReactNode;
  className?: string;
  density?: CardGridDensity;
  "aria-label"?: string;
}) {
  return (
    <div className="@container">
      <ul aria-label={ariaLabel} className={cn("grid", DENSITY[density], className)}>
        {children}
      </ul>
    </div>
  );
}
