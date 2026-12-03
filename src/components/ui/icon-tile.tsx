import type { LucideIcon } from "lucide-react";
import { cn } from "./cn";

const sizes = {
  sm: { box: "size-8 rounded-control", icon: 16 },
  lg: { box: "size-12 rounded-tile", icon: 24 },
} as const;

const tones = {
  accent: "bg-linear-to-br from-accent to-accent-hover text-on-accent",
  neutral: "bg-surface-2 text-muted border border-line",
} as const;

/** Квадратна плитка з іконкою (заголовки сторінок/панелей, логотип). */
export function IconTile({
  icon: Icon,
  size = "lg",
  tone = "accent",
  className,
}: {
  icon: LucideIcon;
  size?: keyof typeof sizes;
  tone?: keyof typeof tones;
  className?: string;
}) {
  const s = sizes[size];
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center", s.box, tones[tone], className)}
      aria-hidden="true"
    >
      <Icon size={s.icon} strokeWidth={1.75} />
    </span>
  );
}
