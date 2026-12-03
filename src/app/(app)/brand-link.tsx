import Link from "next/link";
import { cn } from "@/components/ui/cn";

/** Логотип-плитка (градієнт акценту) з посиланням на головну. */
export function BrandLink({ size = "lg", className }: { size?: "sm" | "lg"; className?: string }) {
  return (
    <Link
      href="/"
      aria-label="kyo-collector, на головну"
      className={cn(
        "inline-flex shrink-0 items-center justify-center bg-linear-to-br from-accent to-accent-hover font-display font-bold text-on-accent interactive hover:brightness-110 focus-visible:focus-ring",
        size === "lg" ? "size-12 rounded-panel text-base" : "size-9 rounded-tile text-[13px]",
        className,
      )}
    >
      kyo
    </Link>
  );
}
