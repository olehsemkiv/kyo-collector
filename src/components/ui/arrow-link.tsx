import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "./cn";

/** Посилання «далі»/«назад» у межах сторінки: muted -> fg, шеврон зсувається на 2px. */
export function ArrowLink({
  href,
  direction = "forward",
  className,
  children,
}: {
  href: string;
  direction?: "forward" | "back";
  className?: string;
  children: React.ReactNode;
}) {
  const back = direction === "back";
  const Icon = back ? ChevronLeft : ChevronRight;
  const icon = (
    <Icon
      size={16}
      strokeWidth={1.75}
      aria-hidden="true"
      className={cn(
        "interactive motion-reduce:transform-none",
        back ? "group-hover:-translate-x-0.5" : "group-hover:translate-x-0.5",
      )}
    />
  );
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex items-center gap-0.5 rounded-control text-[13px] text-muted interactive hover:text-fg focus-visible:focus-ring",
        className,
      )}
    >
      {back ? icon : null}
      {children}
      {back ? null : icon}
    </Link>
  );
}
