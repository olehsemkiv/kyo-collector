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
  shape = "pill",
  iconClassName,
  className,
  children,
}: {
  tone?: PhotoBadgeTone;
  icon?: LucideIcon;
  /** `circle` — квадратний кружок лише з іконкою (зірочка вітрини). */
  shape?: "pill" | "circle";
  iconClassName?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full bg-overlay text-xs font-medium text-white backdrop-blur-sm",
        shape === "circle" ? "size-7 justify-center" : "gap-1 px-2 py-0.5",
        className,
      )}
    >
      {Icon ? (
        <Icon
          size={shape === "circle" ? 16 : 12}
          strokeWidth={2}
          aria-hidden="true"
          className={cn(iconTones[tone], iconClassName)}
        />
      ) : null}
      {children}
    </span>
  );
}
