import { useId } from "react";
import { Star } from "lucide-react";
import { IconTile } from "@/components/ui/icon-tile";
import { SHOWCASE_LIMIT } from "@/lib/collection/showcase";
import { showcaseLayout } from "@/lib/collection/showcase-layout";
import type { CardListItem } from "@/lib/types/card";
import { ShowcaseCard } from "./showcase-card";
import { ShowcaseTilt } from "./showcase-tilt";

/**
 * Вітрина-«сцена»: єдине гучне місце профілю. Картки стоять на градієнтній сцені аква + корал,
 * перша (остання позначена зірочкою) — головна, більша за решту.
 */
export function ShowcaseStage({
  items,
  isOwner,
  fromUsername,
}: {
  items: CardListItem[];
  isOwner: boolean;
  fromUsername?: string;
}) {
  const headingId = useId();
  const layout = showcaseLayout(items.length);
  const card = (c: CardListItem, i: number) => (
    <ShowcaseCard
      key={c.id}
      card={c}
      index={i}
      className={i === 0 ? layout.heroClass : layout.itemClass}
      fromUsername={fromUsername}
      isOwner={isOwner}
    />
  );
  const split = layout.mode === "grid";
  const first = split ? items.slice(0, 1) : items;
  const rest = split ? items.slice(1) : [];
  return (
    <section
      aria-labelledby={headingId}
      className="@container stage-bg overflow-hidden rounded-panel"
    >
      {/* Падинг — на внутрішньому блоці, бо @container не може стилізувати сам себе; p-5 синхронний із -mx-5 стрічки. */}
      <div className="p-5 @3xl:p-8">
        <div className="mb-6 flex items-center gap-3">
          <IconTile icon={Star} size="sm" />
          <h2 id={headingId} className="text-base font-semibold text-stage-fg">
            Вітрина
          </h2>
          {isOwner && (
            <span className="text-[13px] tabular-nums text-stage-muted">
              {items.length} / {SHOWCASE_LIMIT}
            </span>
          )}
        </div>
        <ShowcaseTilt className={layout.outerClass}>
          <ul
            role="list"
            aria-label="Картки у вітрині"
            className={layout.listClass}
          >
            {first.map((c, i) => card(c, i))}
          </ul>
          {rest.length > 0 && (
            <ul
              role="list"
              aria-label="Решта карток вітрини"
              className={layout.restListClass}
            >
              {rest.map((c, i) => card(c, i + 1))}
            </ul>
          )}
        </ShowcaseTilt>
      </div>
    </section>
  );
}
