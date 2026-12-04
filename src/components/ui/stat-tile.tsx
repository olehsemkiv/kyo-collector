import type { LucideIcon } from "lucide-react";
import { IconTile } from "./icon-tile";

/**
 * Значення зі статистики: іконка, число, підпис.
 * `tile` — плитка з рамкою; `inline` — без рамки (смужка під банером профілю).
 */
export function StatTile({
  icon,
  value,
  label,
  variant = "tile",
}: {
  icon: LucideIcon;
  value: number | string;
  label: string;
  variant?: "tile" | "inline";
}) {
  const inline = variant === "inline";
  return (
    <div
      className={
        inline
          ? "flex items-center gap-3"
          : "flex items-center gap-3 rounded-tile border border-line bg-surface-2 p-3"
      }
    >
      <IconTile icon={icon} size="sm" tone="neutral" />
      <dl
        className={
          inline
            ? "flex min-w-0 items-baseline gap-1.5 whitespace-nowrap"
            : "flex min-w-0 flex-col"
        }
      >
        <dt
          className={
            inline ? "order-2 text-sm text-muted" : "order-2 mt-1 text-xs text-muted"
          }
        >
          {label}
        </dt>
        <dd
          className={
            inline
              ? "text-lg leading-none font-semibold text-fg tabular-nums"
              : "text-xl leading-none font-semibold text-fg tabular-nums"
          }
        >
          {value}
        </dd>
      </dl>
    </div>
  );
}
