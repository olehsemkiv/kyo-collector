import { extendTailwindMerge } from "tailwind-merge";

/** Кольорові токени з `@theme inline` у globals.css. */
const COLOR_TOKENS = [
  "bg",
  "surface",
  "surface-2",
  "line",
  "line-strong",
  "line-hover",
  "fg",
  "muted",
  "subtle",
  "overlay",
  "field-border",
  "photo-have",
  "photo-shipping",
  "photo-wishlist",
  "photo-accent",
  "accent",
  "accent-hover",
  "on-accent",
  "accent-ink",
  "accent-soft",
  "accent-2",
  "focus",
  "have",
  "have-soft",
  "have-ink",
  "shipping",
  "shipping-soft",
  "shipping-ink",
  "wishlist",
  "wishlist-soft",
  "wishlist-ink",
  "danger",
  "danger-soft",
  "danger-ink",
  "on-danger",
  "warning",
  "warning-soft",
  "warning-ink",
  "stage-fg",
  "stage-muted",
  "stage-line",
  "stage-ring",
  "hero-fg",
  "hero-muted",
  "hero-line",
];

const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      color: COLOR_TOKENS,
      radius: ["panel", "tile", "photo", "control"],
      shadow: ["lift", "pop"],
    },
  },
});

/** Склеює класи й розв'язує конфлікти утиліт Tailwind (виграє останній), враховуючи токени проєкту. */
export function cn(...parts: Array<string | false | null | undefined>) {
  return twMerge(parts.filter(Boolean).join(" "));
}
