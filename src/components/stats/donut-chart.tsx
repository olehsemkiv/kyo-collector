"use client";

import { Pie, PieChart, Tooltip, type TooltipContentProps } from "recharts";
import { CARD_FORMS, COPY_FORMS, plural, type Slice } from "@/lib/stats/slices";

const SIZE = 240;

type Datum = Slice & { fill: string };

function ChartTooltip({ active, payload }: TooltipContentProps) {
  const d = active ? (payload?.[0]?.payload as Datum | undefined) : undefined;
  if (!d) return null;
  return (
    <div className="rounded-control border border-line bg-surface px-3 py-2 text-xs shadow-pop">
      <p className="font-medium text-fg">
        {d.label}
        {d.sublabel ? ` · ${d.sublabel}` : ""}
      </p>
      <p className="text-fg">
        {d.cards} {plural(d.cards, CARD_FORMS)} ({d.percentLabel})
      </p>
      {d.copies !== d.cards && (
        <p className="text-muted">
          {d.copies} {plural(d.copies, COPY_FORMS)}
        </p>
      )}
    </div>
  );
}

export function DonutChart({
  slices,
  ariaLabel,
  centerValue,
  centerCaption,
  describedBy,
}: {
  slices: Slice[];
  ariaLabel: string;
  centerValue: string;
  centerCaption: string;
  describedBy?: string;
}) {
  if (slices.length === 0) return null;
  const data: Datum[] = slices.map((s) => ({ ...s, fill: s.color }));
  return (
    <div className="shrink-0">
      <div
        role="img"
        aria-label={ariaLabel}
        aria-describedby={describedBy}
        className="relative"
        style={{ width: SIZE, height: SIZE }}
      >
        <PieChart width={SIZE} height={SIZE} accessibilityLayer={false}>
          <Pie
            data={data}
            dataKey="cards"
            nameKey="label"
            innerRadius={70}
            outerRadius={110}
            startAngle={90}
            endAngle={-270}
            paddingAngle={slices.length > 1 ? 1 : 0}
            stroke="var(--surface)"
            strokeWidth={2}
            isAnimationActive={false}
          />
          <Tooltip content={ChartTooltip} />
        </PieChart>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-3xl font-semibold text-fg tabular-nums">{centerValue}</span>
          <span className="text-xs text-muted">{centerCaption}</span>
        </div>
      </div>
    </div>
  );
}
