import type { ButtonHTMLAttributes } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "./cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "glass";
export type ButtonSize = "sm" | "md";

const base =
  "inline-flex items-center justify-center gap-2 rounded-control font-medium whitespace-nowrap " +
  "interactive focus-visible:focus-ring " +
  "aria-disabled:pointer-events-none aria-disabled:cursor-not-allowed aria-disabled:opacity-50 " +
  "disabled:cursor-not-allowed disabled:opacity-50";

const variants: Record<ButtonVariant, string> = {
  primary:
    "bg-accent text-on-accent not-disabled:hover:bg-accent-hover not-disabled:active:translate-y-px",
  secondary:
    "border border-line-strong bg-surface-2 text-fg not-disabled:hover:bg-line not-disabled:active:translate-y-px",
  ghost: "text-muted not-disabled:hover:bg-surface-2 not-disabled:hover:text-fg",
  /** Лише для банера профілю (токени hero-*). */
  glass:
    "border border-hero-line bg-hero-fg/10 text-hero-fg not-disabled:hover:bg-hero-fg/20 not-disabled:active:translate-y-px",
  danger:
    "bg-danger-soft text-danger-ink border border-danger/40 not-disabled:hover:bg-danger not-disabled:hover:text-on-danger not-disabled:active:translate-y-px",
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-[13px]",
  md: "h-10 px-4 text-sm",
};

/** Класи кнопки для `Link` та інших не-button елементів. */
export function buttonClasses({
  variant = "primary",
  size = "md",
  className,
}: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}) {
  return cn(base, variants[variant], sizes[size], className);
}

export function Button({
  variant = "primary",
  size = "md",
  icon: Icon,
  className,
  type = "button",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
}) {
  return (
    <button type={type} className={buttonClasses({ variant, size, className })} {...rest}>
      {Icon ? <Icon size={16} strokeWidth={1.75} aria-hidden="true" /> : null}
      {children}
    </button>
  );
}
