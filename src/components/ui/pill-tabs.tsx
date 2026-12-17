import Link from "next/link";
import { cn } from "./cn";

/** Колір вкладки: `accent` за замовчуванням; статуси колекції — свої кольори з крапкою. */
export type PillTabTone = "accent" | "have" | "shipping" | "wishlist";

// Статичні рядки класів (Tailwind бачить їх повністю).
const TONES: Record<PillTabTone, { on: string; dot: string; count: string }> = {
  accent: { on: "border-accent bg-accent-soft text-accent-ink", dot: "bg-accent", count: "text-accent-ink" },
  have: { on: "border-have bg-have-soft text-have-ink", dot: "bg-have", count: "text-have-ink" },
  shipping: { on: "border-shipping bg-shipping-soft text-shipping-ink", dot: "bg-shipping", count: "text-shipping-ink" },
  wishlist: { on: "border-wishlist bg-wishlist-soft text-wishlist-ink", dot: "bg-wishlist", count: "text-wishlist-ink" },
};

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
  /** Колір активної вкладки. */
  tone?: PillTabTone;
  /** Кольорова крапка перед підписом (для статусів). */
  dot?: boolean;
};

/** Вкладки-пілюлі з обведенням: активна — рамка й м'яка заливка свого кольору (`tone`), опційно з крапкою. */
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
      <ul className="flex flex-wrap gap-2">
        {items.map((item) => {
          const tone = TONES[item.tone ?? "accent"];
          return (
            <li key={item.href} className="max-w-full min-w-0">
              <Link
                href={item.href}
                scroll={scroll}
                aria-current={item.current ? "page" : undefined}
                title={item.title}
                className={cn(
                  "inline-flex h-9 max-w-full items-center gap-2 rounded-full border px-4 text-sm font-medium interactive focus-visible:focus-ring",
                  item.current ? tone.on : "border-line text-muted hover:border-line-strong hover:text-fg",
                )}
              >
                {item.dot && <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", tone.dot)} />}
                {item.leading}
                <span className="min-w-0 truncate">{item.label}</span>
                {item.count !== undefined ? (
                  <>
                    <span className="sr-only">, {item.countLabel ?? item.count}</span>
                    <span
                      aria-hidden="true"
                      className={cn("shrink-0 text-xs tabular-nums", item.current ? tone.count : "text-subtle")}
                    >
                      {item.count}
                    </span>
                  </>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
