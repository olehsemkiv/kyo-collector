import { LazyDonutChart } from "./donut-loader";
import { useId } from "react";
import {
  CARD_FORMS,
  CARD_FORMS_GEN,
  largestRemainderPercents,
  percentLabel,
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
}: {
  title: string;
  slices: Slice[];
  items: StatItem[];
  total: { cards: number; copies: number };
  showGroupColumn: boolean;
  unitLabel: "альбомами" | "учасницями" | "групами";
}) {
  const sorted = sortStatItems(items.filter((i) => i.cards > 0));
  const percents = largestRemainderPercents(sorted.map((i) => i.cards));
  const showCopies = total.copies !== total.cards;
  const legendId = `legend-${useId()}`;
  const noun =
    unitLabel === "альбомами" ? "Усі альбоми" : unitLabel === "групами" ? "Усі групи" : "Усі учасниці";
  const columnLabel =
    unitLabel === "альбомами" ? "Альбом" : unitLabel === "групами" ? "Група" : "Учасниця";

  return (
    <section className="min-w-0 space-y-4">
      <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500">{title}</h2>
      <figure className="m-0 flex flex-col gap-6 sm:flex-row sm:items-start">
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
        <ol
          id={legendId}
          className="min-w-0 flex-1 space-y-1.5 text-sm"
        >
          {slices.map((s) => (
            <li key={s.key} className="flex items-baseline gap-2">
              <span
                aria-hidden="true"
                className="inline-block size-3 shrink-0 translate-y-0.5 rounded-sm"
                style={{ backgroundColor: s.color }}
              />
              <span className="min-w-0 flex-1 break-words text-zinc-900">
                {s.label}
                {s.sublabel && <span className="text-xs text-zinc-500"> · {s.sublabel}</span>}
              </span>
              <span className="tabular-nums text-zinc-700">{s.cards}</span>
              <span className="w-10 text-right tabular-nums text-zinc-500">{s.percentLabel}</span>
            </li>
          ))}
        </ol>
      </figure>
      <details className="text-sm">
        <summary className="cursor-pointer text-zinc-600 hover:text-zinc-900">
          {noun} ({sorted.length})
        </summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-max text-left">
            <thead className="text-xs text-zinc-500">
              <tr>
                <th scope="col" className="py-1 pr-4 font-medium">
                  {columnLabel}
                </th>
                {showGroupColumn && (
                  <th scope="col" className="py-1 pr-4 font-medium">
                    Група
                  </th>
                )}
                <th scope="col" className="py-1 pr-4 text-right font-medium">
                  Картки
                </th>
                {showCopies && (
                  <th scope="col" className="py-1 pr-4 text-right font-medium">
                    Копії
                  </th>
                )}
                <th scope="col" className="py-1 text-right font-medium">
                  %
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {sorted.map((i, idx) => (
                <tr key={i.key}>
                  <th scope="row" className="py-1 pr-4 font-normal text-zinc-900">
                    {i.label}
                  </th>
                  {showGroupColumn && <td className="py-1 pr-4 text-zinc-600">{i.sublabel ?? "—"}</td>}
                  <td className="py-1 pr-4 text-right tabular-nums">{i.cards}</td>
                  {showCopies && <td className="py-1 pr-4 text-right tabular-nums">{i.copies}</td>}
                  <td className="py-1 text-right tabular-nums text-zinc-600">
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
