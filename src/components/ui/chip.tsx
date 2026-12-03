import Link from "next/link";
import { X } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "./cn";

const base =
  "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] interactive focus-visible:focus-ring";

function stateClasses(selected: boolean) {
  return selected
    ? "border-accent bg-accent-soft text-accent-ink"
    : "border-line bg-surface text-muted hover:border-line-strong hover:text-fg";
}

/**
 * Чип. З `href` — посилання (`aria-current` для вибраного), без `href` — кнопка
 * (`aria-pressed`). `removable` додає іконку «×»: чип-посилання, що прибирає
 * фільтр (вкладених інтерактивних елементів немає).
 */
export function Chip({
  selected = false,
  href,
  count,
  removable = false,
  className,
  children,
  ...rest
}: {
  selected?: boolean;
  href?: string;
  count?: number;
  removable?: boolean;
  className?: string;
  children: React.ReactNode;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "className" | "type" | "aria-pressed">) {
  const content = (
    <>
      {children}
      {count !== undefined ? (
        <span className="text-xs tabular-nums opacity-70">{count}</span>
      ) : null}
      {removable ? <X size={14} strokeWidth={1.75} aria-hidden="true" /> : null}
    </>
  );
  const classes = cn(base, stateClasses(selected), className);
  if (href !== undefined) {
    return (
      <Link href={href} aria-current={selected ? "true" : undefined} className={classes}>
        {content}
      </Link>
    );
  }
  return (
    <button {...rest} type="button" aria-pressed={selected} className={classes}>
      {content}
    </button>
  );
}
