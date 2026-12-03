import { Star } from "lucide-react";
import { PhotoBadge } from "@/components/ui/photo-badge";

/** Неклікабельна ★ на картці з вітрини друга. Позиціонується відносно обгортки плитки. */
export function FeaturedBadge() {
  return (
    <span role="img" aria-label="У вітрині" title="У вітрині" className="absolute right-3 top-3">
      <PhotoBadge shape="circle" tone="shipping" icon={Star} iconClassName="fill-current" />
    </span>
  );
}
