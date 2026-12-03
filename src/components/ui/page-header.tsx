import Link from "next/link";
import { ChevronLeft, type LucideIcon } from "lucide-react";
import { IconTile } from "./icon-tile";
import { cn } from "./cn";

export const pageTitleClasses =
  "font-display text-[1.75rem] leading-tight font-semibold tracking-[-0.01em] break-words text-fg";

/** Заголовок сторінки: плитка-іконка + H1 (display-шрифт) + підзаголовок. */
export function PageHeader({
  icon,
  leading,
  title,
  description,
  actions,
  back,
  className,
  preserveLineBreaks = false,
}: {
  icon: LucideIcon;
  /** Замість плитки-іконки (наприклад, аватар власника сторінки). */
  leading?: React.ReactNode;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  back?: { href: string; label: string };
  /** Додаткові класи шапки (напр. менший нижній відступ замість mb-6). */
  className?: string;
  /** Зберігати переноси рядків в описі (довільний текст користувача). */
  preserveLineBreaks?: boolean;
}) {
  return (
    <header className={cn("mb-6", className)}>
      {back ? (
        <Link
          href={back.href}
          className="group mb-3 inline-flex items-center gap-0.5 rounded-control text-[13px] text-muted interactive hover:text-fg focus-visible:focus-ring"
        >
          <ChevronLeft
            size={16}
            strokeWidth={1.75}
            aria-hidden="true"
            className="interactive group-hover:-translate-x-0.5 motion-reduce:group-hover:translate-x-0"
          />
          {back.label}
        </Link>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          {leading ?? <IconTile icon={icon} size="lg" />}
          <div className="min-w-0">
            <h1 className={pageTitleClasses}>
              {title}
            </h1>
            {description ? (
              <p className={cn("mt-0.5 max-w-prose text-sm text-muted", preserveLineBreaks && "break-words whitespace-pre-line")}>{description}</p>
            ) : null}
          </div>
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
    </header>
  );
}
