import { LazyDonutChart } from "./donut-loader";
import { StatThumb } from "./stat-thumb";
import { useId } from "react";
import {
  CARD_FORMS,
  CARD_FORMS_GEN,
  largestRemainderPercents,
  percentLabel,
  percentsOfBase,
  plural,
  sortStatItems,
  type Slice,
  type StatItem,
} from "@/lib/stats/slices";

export function StatsBreakdown({
  title,
  slices,
  items,
  total,
  showGroupColumn,
  unitLabel,
  headingLevel = 2,
  percentBase,
}: {
  title: string;
  slices: Slice[];
  items: StatItem[];
  total: { cards: number; copies: number };
  showGroupColumn: boolean;
  unitLabel: "альбомами" | "учасницями" | "групами";
  /** Рівень заголовка: 3, коли розбивка лежить усередині панелі з власним h2. */
  headingLevel?: 2 | 3;
  /**
   * База відсотків у таблиці й смужках (типово — сума карток розбивки). Для «За учасницями» це реальна
   * кількість карток: юніт-картка рахується кожній учасниці, тож сума відсотків може бути > 100.
   * Підпис діаграми й центр завжди беруть `total`.
   */
  percentBase?: number;
}) {
  const thumbShape = unitLabel === "учасницями" ? "round" : "square";
  const Heading = `h${headingLevel}` as const;
  const sorted = sortStatItems(items.filter((i) => i.cards > 0));
  const percents =
    percentBase === undefined
      ? largestRemainderPercents(sorted.map((i) => i.cards))
      : percentsOfBase(sorted.map((i) => i.cards), percentBase);
  const barBase = percentBase ?? total.cards;
  const showCopies = total.copies !== total.cards;
  const legendId = `legend-${useId()}`;
  const noun =
    unitLabel === "альбомами" ? "Усі альбоми" : unitLabel === "групами" ? "Усі групи" : "Усі учасниці";
  const columnLabel =
    unitLabel === "альбомами" ? "Альбом" : unitLabel === "групами" ? "Група" : "Учасниця";

  return (
    <section className="min-w-0 space-y-4">
      <Heading className="text-base font-semibold text-fg">{title}</Heading>
      <figure className="m-0 flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-8">
        <figcaption className="sr-only">
          Розподіл {total.cards} {plural(total.cards, CARD_FORMS_GEN)} за {unitLabel}
        </figcaption>
        <LazyDonutChart
          slices={slices}
          ariaLabel={`Діаграма: розподіл ${total.cards} ${plural(total.cards, CARD_FORMS_GEN)} за ${unitLabel}`}
          centerValue={String(total.cards)}
          centerCaption={plural(total.cards, CARD_FORMS)}
          describedBy={legendId}
        />
        <ol id={legendId} className="w-full min-w-0 max-w-md flex-1 space-y-3 text-sm">
          {slices.map((s) => (
            <li key={s.key}>
              <div className="flex items-baseline gap-2">
                <span
                  aria-hidden="true"
                  className="inline-block size-2.5 shrink-0 translate-y-px rounded-full"
                  style={{ backgroundColor: s.color }}
                />
                <span className="min-w-0 flex-1 truncate font-medium text-fg" title={s.label}>
                  {s.label}
                  {s.sublabel && <span className="text-xs font-normal text-muted"> · {s.sublabel}</span>}
                </span>
                <span className="font-semibold tabular-nums text-fg">{s.cards}</span>
                <span className="w-10 text-right text-xs tabular-nums text-muted">{s.percentLabel}</span>
              </div>
              <div aria-hidden="true" className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${barBase > 0 ? Math.min(100, Math.max(2, (s.cards / barBase) * 100)) : 0}%`,
                    backgroundColor: s.color,
                  }}
                />
              </div>
            </li>
          ))}
        </ol>
      </figure>
      <details className="text-sm">
        <summary className="w-fit cursor-pointer rounded-control text-muted interactive hover:text-fg focus-visible:focus-ring">
          {noun} ({sorted.length})
        </summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-max text-left">
            <thead className="text-xs text-muted">
              <tr>
                <th scope="col" className="py-1.5 pr-4 font-medium">
                  {columnLabel}
                </th>
                {showGroupColumn && (
                  <th scope="col" className="py-1.5 pr-4 font-medium">
                    Група
                  </th>
                )}
                <th scope="col" className="py-1.5 pr-4 text-right font-medium">
                  Картки
                </th>
                {showCopies && (
                  <th scope="col" className="py-1.5 pr-4 text-right font-medium">
                    Копії
                  </th>
                )}
                <th scope="col" className="py-1 text-right font-medium">
                  %
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {sorted.map((i, idx) => (
                <tr key={i.key}>
                  <th scope="row" className="py-1.5 pr-4 font-normal text-fg">
                    <span className="flex items-center gap-2.5">
                      <StatThumb item={i} shape={thumbShape} />
                      <span className="min-w-0">{i.label}</span>
                    </span>
                  </th>
                  {showGroupColumn && <td className="py-1.5 pr-4 text-muted">{i.sublabel ?? "—"}</td>}
                  <td className="py-1.5 pr-4 text-right text-fg tabular-nums">{i.cards}</td>
                  {showCopies && <td className="py-1.5 pr-4 text-right text-fg tabular-nums">{i.copies}</td>}
                  <td className="py-1.5 text-right tabular-nums text-muted">
                    {percentLabel(i.cards, percents[idx])}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
