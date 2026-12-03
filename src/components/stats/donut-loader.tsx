"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import type { DonutChart as DonutChartType } from "./donut-chart";

type Props = ComponentProps<typeof DonutChartType>;

function Placeholder() {
  return (
    <div className="flex size-60 shrink-0 items-center justify-center" aria-hidden="true">
      <div className="size-52 animate-pulse rounded-full border-[40px] border-surface-2 motion-reduce:animate-none" />
    </div>
  );
}

// recharts вантажиться окремим чанком і лише на клієнті; без даних не вантажиться взагалі.
const DonutChart = dynamic(() => import("./donut-chart").then((m) => m.DonutChart), {
  ssr: false,
  loading: () => <Placeholder />,
});

export function LazyDonutChart(props: Props) {
  if (props.slices.length === 0) return null;
  return <DonutChart {...props} />;
}
