import type { LucideIcon } from "lucide-react";
import { cn } from "./cn";

// Єдине місце, де дозволений text-white: бейдж лежить на фото й не залежить від теми.
const iconTones = {
  neutral: "text-white",
  have: "text-photo-have",
  shipping: "text-photo-shipping",
  wishlist: "text-photo-wishlist",
  accent: "text-photo-accent",
} as const;

export type PhotoBadgeTone = keyof typeof iconTones;

/** Напівпрозорий темний бейдж на фото. Позицію (absolute …) задає батько. */
export function PhotoBadge({
  tone = "neutral",
  icon: Icon,
  className,
  children,
}: {
  tone?: PhotoBadgeTone;
  icon?: LucideIcon;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-overlay px-2 py-0.5 text-xs font-medium text-white backdrop-blur-sm",
        className,
      )}
    >
      {Icon ? (
        <Icon size={12} strokeWidth={2} aria-hidden="true" className={iconTones[tone]} />
      ) : null}
      {children}
    </span>
  );
}
