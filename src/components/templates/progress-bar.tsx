import { progressOf } from "@/lib/templates/progress";

/** Одношаровий зелений бар: лише «В наявності». «В дорозі» — дрібним сірим текстом поруч. */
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
  return (
    <div className={`space-y-1 ${className}`}>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={Math.max(total, 1)}
        aria-valuenow={have}
        aria-valuetext={`${have} з ${total}`}
        className="h-2 overflow-hidden rounded-full bg-zinc-200"
      >
        <div
          className="h-full rounded-full bg-green-600"
          style={{ width: `${total > 0 ? (have / total) * 100 : 0}%` }}
        />
      </div>
      <p className="flex flex-wrap items-baseline gap-x-2 text-xs text-zinc-700">
        <span className="font-medium">
          {have} / {total} · {p.percent === null ? "—" : `${p.percent} %`}
        </span>
        {shipping > 0 && <span className="text-zinc-500">+{shipping} в дорозі</span>}
      </p>
    </div>
  );
}
