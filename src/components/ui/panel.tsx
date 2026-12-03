import { useId } from "react";
import Link from "next/link";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { IconTile } from "./icon-tile";
import { cn } from "./cn";

const paddings = { none: "", md: "p-4 md:p-5" } as const;

/** Панель: тло --surface, тонка рамка, радіус 16px. */
export function Panel({
  as: Tag = "section",
  title,
  description,
  icon,
  action,
  padding = "md",
  headingLevel = 2,
  className,
  children,
  ...rest
}: {
  as?: "section" | "div" | "aside" | "article";
  title?: string;
  description?: string;
  icon?: LucideIcon;
  /** Посилання «Усі …» з шевроном. */
  action?: { href: string; label: string };
  padding?: keyof typeof paddings;
  /** Рівень заголовка панелі (за замовчуванням h2). */
  headingLevel?: 2 | 3 | 4;
  className?: string;
  children?: React.ReactNode;
} & Omit<React.HTMLAttributes<HTMLElement>, "title">) {
  const hasHeader = Boolean(title || action || description || icon);
  const Heading = `h${headingLevel}` as const;
  const headingId = useId();
  return (
    <Tag
      className={cn("rounded-panel border border-line bg-surface", paddings[padding], className)}
      aria-labelledby={title && Tag !== "div" ? headingId : undefined}
      {...rest}
    >
      {hasHeader ? (
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            {icon ? <IconTile icon={icon} size="sm" /> : null}
            <div className="min-w-0">
              {title ? <Heading id={headingId} className="text-base font-semibold text-fg">
                  {title}
                </Heading> : null}
              {description ? <p className="text-[13px] text-muted">{description}</p> : null}
            </div>
          </div>
          {action ? (
            <Link
              href={action.href}
              className="group inline-flex shrink-0 items-center gap-0.5 rounded-control text-[13px] text-muted interactive hover:text-fg focus-visible:focus-ring"
            >
              {action.label}
              <ChevronRight
                size={16}
                strokeWidth={1.75}
                aria-hidden="true"
                className="interactive group-hover:translate-x-0.5 motion-reduce:group-hover:translate-x-0"
              />
            </Link>
          ) : null}
        </div>
      ) : null}
      {children}
    </Tag>
  );
}
