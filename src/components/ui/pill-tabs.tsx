import Link from "next/link";
import { cn } from "./cn";

export type PillTabItem = {
  href: string;
  label: string;
  count?: number | string;
  /** Повна назва лічильника для скрінрідера («5 карток»); без нього читається саме число. */
  countLabel?: string;
  title?: string;
  /** Маленький елемент перед підписом (наприклад, аватар). */
  leading?: React.ReactNode;
  current: boolean;
};

/** Вкладки-пілюлі: nav із посиланнями, активна заливкою акценту. */
export function PillTabs({
  items,
  "aria-label": ariaLabel,
  className,
  scroll,
}: {
  items: PillTabItem[];
  "aria-label": string;
  className?: string;
  /** `false` — не прокручувати нагору після переходу (перемикачі в межах сторінки). */
  scroll?: boolean;
}) {
  return (
    <nav aria-label={ariaLabel} className={className}>
      <ul className="flex flex-wrap gap-1.5">
        {items.map((item) => (
          <li key={item.href} className="max-w-full min-w-0">
            <Link
              href={item.href}
              scroll={scroll}
              aria-current={item.current ? "page" : undefined}
              title={item.title}
              className={cn(
                "inline-flex h-9 max-w-full items-center gap-2 rounded-full px-4 text-sm font-medium interactive focus-visible:focus-ring",
                item.current
                  ? "bg-accent text-on-accent"
                  : "text-muted hover:bg-surface-2 hover:text-fg",
              )}
            >
              {item.leading}
              <span className="min-w-0 truncate">{item.label}</span>
              {item.count !== undefined ? (
                <>
                  <span className="sr-only">, {item.countLabel ?? item.count}</span>
                  <span aria-hidden="true" className="shrink-0 text-xs tabular-nums opacity-80">
                    {item.count}
                  </span>
                </>
              ) : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
