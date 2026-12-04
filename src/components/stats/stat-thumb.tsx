import { Disc3, UsersRound } from "lucide-react";
import { CatalogImage } from "@/components/catalog-image";
import { cn } from "@/components/ui/cn";
import type { StatItem } from "@/lib/stats/slices";

/** Мініатюра 28px у таблиці розбивки: зображення, літера-заглушка або іконка. Декоративна. */
export function StatThumb({ item, shape }: { item: StatItem; shape: "square" | "round" }) {
  if (item.kind === "other") return null;
  const rounded = shape === "round" ? "rounded-full" : "rounded-photo";
  if (item.kind === "none") {
    // Іконка залежить від типу розбивки: учасниці — UsersRound, альбоми/групи — Disc3.
    const Icon = shape === "round" ? UsersRound : Disc3;
    return (
      <span
        aria-hidden="true"
        className={cn("flex size-7 shrink-0 items-center justify-center bg-surface-2 text-subtle", rounded)}
      >
        <Icon size={16} strokeWidth={1.75} />
      </span>
    );
  }
  return (
    <CatalogImage
      path={item.imagePath ?? null}
      alt=""
      fallbackLabel={item.label}
      fallbackTextClassName="text-[11px]"
      sizes="28px"
      className={cn("size-7", rounded)}
    />
  );
}
