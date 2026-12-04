import type { CSSProperties } from "react";
import { progressOf } from "@/lib/templates/progress";

/** Одношаровий бар (червона → жовта → зелена за відсотком have): лише «В наявності». «В дорозі» — дрібним приглушеним текстом поруч. */
export function ProgressBar({
  have,
  shipping,
  total,
  label,
  className = "",
}: {
  have: number;
  shipping: number;
  total: number;
  /** Для скрінрідера: що саме рахується. */
  label: string;
  className?: string;
}) {
  const p = progressOf(have, shipping, total);
  const pct = total > 0 ? Math.min(100, (have / total) * 100) : 0;
  return (
    <div className={`space-y-1 ${className}`}>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={Math.max(total, 1)}
        aria-valuenow={have}
        aria-valuetext={`${have} з ${total}`}
        className="h-2 overflow-hidden rounded-full bg-surface-2"
      >
        <div
          className="h-full rounded-full progress-fill"
          style={
            {
              width: `${pct}%`,
              "--progress": pct,
            } as CSSProperties
          }
        />
      </div>
      <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-fg">
        <span className="font-medium">
          {have} / {total} · {p.percent === null ? "—" : `${p.percent} %`}
        </span>
        {shipping > 0 && <span className="text-muted">+{shipping} в дорозі</span>}
      </p>
    </div>
  );
}
