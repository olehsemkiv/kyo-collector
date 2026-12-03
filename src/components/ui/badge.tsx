import type { LucideIcon } from "lucide-react";
import { cn } from "./cn";

const tones = {
  neutral: "bg-surface-2 text-muted",
  accent: "bg-accent-soft text-accent-ink",
  have: "bg-have-soft text-have-ink",
  shipping: "bg-shipping-soft text-shipping-ink",
  wishlist: "bg-wishlist-soft text-wishlist-ink",
  danger: "bg-danger-soft text-danger-ink",
} as const;

export type BadgeTone = keyof typeof tones;

/** Невеликий статусний бейдж (текстовий, не на фото). */
export function Badge({
  tone = "neutral",
  icon: Icon,
  className,
  children,
}: {
  tone?: BadgeTone;
  icon?: LucideIcon;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
        tones[tone],
        className,
      )}
    >
      {Icon ? <Icon size={12} strokeWidth={2} aria-hidden="true" /> : null}
      {children}
    </span>
  );
}
