import Link from "next/link";
import { X } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "./cn";

// `relative`: прихований `sr-only` (position: absolute) прив'язується до чипа, а не до
// початкового блоку — інакше в scroll-ряду на телефоні він розширює сторінку вбік.
const base =
  "relative inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] interactive focus-visible:focus-ring";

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
  countLabel,
  removable = false,
  scroll,
  active = selected,
  className,
  children,
  ...rest
}: {
  selected?: boolean;
  /** Візуальний акцент без семантики «вибрано» (наприклад, активні фільтри з «×»). */
  active?: boolean;
  href?: string;
  count?: number;
  /** Повна назва лічильника для скрінрідера («4 картки»). */
  countLabel?: string;
  removable?: boolean;
  /** Для посилань: `false` — не прокручувати нагору після переходу. */
  scroll?: boolean;
  className?: string;
  children: React.ReactNode;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "className" | "type" | "aria-pressed">) {
  const content = (
    <>
      {children}
      {count !== undefined ? (
        <>
          <span className="sr-only">, {countLabel ?? count}</span>
          <span aria-hidden="true" className="text-xs tabular-nums opacity-70">
            {count}
          </span>
        </>
      ) : null}
      {removable ? <X size={14} strokeWidth={1.75} aria-hidden="true" /> : null}
    </>
  );
  const classes = cn(base, stateClasses(active), className);
  if (href !== undefined) {
    return (
      <Link
        href={href}
        scroll={scroll}
        aria-current={selected && !removable ? "page" : undefined}
        aria-label={rest["aria-label"]}
        className={classes}
      >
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
