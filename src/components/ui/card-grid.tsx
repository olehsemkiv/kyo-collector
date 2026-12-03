import { cn } from "./cn";

/**
 * Сітка карток: 2 -> 3 -> 4 -> 5 -> 6 колонок за шириною самої колонки
 * (container queries), а не вікна. Діти — `<li>`.
 */
export function CardGrid({
  children,
  className,
  "aria-label": ariaLabel,
}: {
  children: React.ReactNode;
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <div className="@container">
      <ul
        aria-label={ariaLabel}
        className={cn(
          "grid grid-cols-2 gap-3 @sm:grid-cols-3 @xl:grid-cols-4 @2xl:grid-cols-5 @3xl:grid-cols-6 @3xl:gap-4",
          className,
        )}
      >
        {children}
      </ul>
    </div>
  );
}
