import type { LucideIcon } from "lucide-react";
import { IconTile } from "./icon-tile";

/** Плитка зі значенням (шапка профілю): іконка, число, підпис. */
export function StatTile({
  icon,
  value,
  label,
}: {
  icon: LucideIcon;
  value: number | string;
  label: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-tile border border-line bg-surface-2 p-3">
      <IconTile icon={icon} size="sm" tone="neutral" />
      <dl className="flex min-w-0 flex-col">
        <dt className="order-2 mt-1 text-xs text-muted">{label}</dt>
        <dd className="text-xl leading-none font-semibold text-fg tabular-nums">{value}</dd>
      </dl>
    </div>
  );
}
