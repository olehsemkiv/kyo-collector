import { Shapes } from "lucide-react";
import { cn } from "@/components/ui/cn";

const SIZES = {
  sm: { box: "size-7", icon: 16 },
  md: { box: "size-12", icon: 20 },
  lg: { box: "size-24", icon: 40 },
} as const;

/** Плитка «Інше» (картки без альбому) замість обкладинки. Декоративна. */
export function NoAlbumTile({
  size = "md",
  className,
}: {
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const s = SIZES[size];
  return (
    <span
      aria-hidden="true"
      className={cn("flex shrink-0 items-center justify-center rounded-photo bg-surface-2 text-subtle", s.box, className)}
    >
      <Shapes size={s.icon} strokeWidth={1.75} />
    </span>
  );
}
