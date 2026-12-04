import { useId } from "react";
import Link from "next/link";
import { Star } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { IconTile } from "@/components/ui/icon-tile";
import { cn } from "@/components/ui/cn";
import { SHOWCASE_LIMIT } from "@/lib/collection/showcase";

const SILHOUETTES = [
  "motion-safe:-rotate-6 w-16 @xl:w-20",
  "w-[4.5rem] @xl:w-24 -translate-y-2",
  "motion-safe:rotate-6 w-16 @xl:w-20",
] as const;

/** «Порожня сцена» власника: запрошення обрати картки, а не помилка-порожнеча. */
export function ShowcaseEmpty() {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="@container stage-bg overflow-hidden rounded-panel"
    >
      <div className="p-4 @xl:p-6">
        <div className="mb-4 flex items-center gap-3">
          <IconTile icon={Star} size="sm" />
          <h2 id={headingId} className="text-base font-semibold text-stage-fg">
            Вітрина
          </h2>
          <span className="text-[13px] tabular-nums text-stage-muted">
            0 / {SHOWCASE_LIMIT}
          </span>
        </div>
        <div className="flex flex-col items-center gap-4 py-2 text-center">
          <div
            aria-hidden="true"
            className="flex items-end justify-center gap-3"
          >
            {SILHOUETTES.map((cls) => (
              <span
                key={cls}
                className={cn(
                  "block aspect-[55/85] rounded-photo border-2 border-dashed border-stage-line",
                  cls,
                )}
              />
            ))}
          </div>
          <div className="max-w-md space-y-1.5">
            <h3 className="text-base font-semibold text-stage-fg">
              Тут стоятимуть ваші найкращі картки
            </h3>
            <p className="text-sm text-stage-muted">
              Позначте зірочкою до {SHOWCASE_LIMIT} карток у колекції або на
              сторінці картки. Остання позначена стане головною
            </p>
          </div>
          <Link href="/cards" className={buttonClasses()}>
            Обрати картки
          </Link>
        </div>
      </div>
    </section>
  );
}
