import Link from "next/link";
import { cn } from "./cn";

export type PillTabItem = {
  href: string;
  label: string;
  count?: number;
  title?: string;
  current: boolean;
};

/** Вкладки-пілюлі: nav із посиланнями, активна заливкою акценту. */
export function PillTabs({
  items,
  "aria-label": ariaLabel,
  className,
}: {
  items: PillTabItem[];
  "aria-label": string;
  className?: string;
}) {
  return (
    <nav aria-label={ariaLabel} className={className}>
      <ul className="flex flex-wrap gap-1.5">
        {items.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={item.current ? "page" : undefined}
              title={item.title}
              className={cn(
                "inline-flex h-9 items-center gap-2 rounded-full px-4 text-sm font-medium interactive focus-visible:focus-ring",
                item.current
                  ? "bg-accent text-on-accent"
                  : "text-muted hover:bg-surface-2 hover:text-fg",
              )}
            >
              {item.label}
              {item.count !== undefined ? (
                <span className="text-xs tabular-nums opacity-80">{item.count}</span>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
