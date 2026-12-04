import { useId } from "react";
import { Star } from "lucide-react";
import { IconTile } from "@/components/ui/icon-tile";
import { SHOWCASE_LIMIT } from "@/lib/collection/showcase";
import { showcaseLayout } from "@/lib/collection/showcase-layout";
import type { CardListItem } from "@/lib/types/card";
import { ShowcaseCard } from "./showcase-card";
import { ShowcaseTilt } from "./showcase-tilt";

/**
 * Компактна вітрина-«сцена» (до 4 карток). Картки стоять на градієнтній сцені аква + корал,
 * перша (остання позначена зірочкою) — головна, підкреслена голограмою.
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
  return (
    <section
      aria-labelledby={headingId}
      className="@container stage-bg overflow-hidden rounded-panel"
    >
      {/* Падинг — на внутрішньому блоці, бо @container не може стилізувати сам себе. */}
      <div className="p-4 @xl:p-6">
        <div className="mb-4 flex items-center gap-3">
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
        <ShowcaseTilt>
          <ul
            role="list"
            aria-label="Картки у вітрині"
            className={layout.listClass}
          >
            {items.map((c, i) => card(c, i))}
          </ul>
        </ShowcaseTilt>
      </div>
    </section>
  );
}
