import { CardGrid, type CardGridDensity } from "@/components/ui/card-grid";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * Скелетон плитки картки з тими ж висотами, що й справжня: рамка + p-2, фото 55/85,
 * підпис 37.5px (13px/20 + 12px/16 + pb-0.5), у каталозі ще блок «Додати» (select + кнопка).
 */
export function CardTileSkeleton({ withAction = false }: { withAction?: boolean }) {
  return (
    <li aria-hidden="true" className="flex min-w-0 flex-col gap-2 rounded-tile border border-line bg-surface p-2">
      <Skeleton className="aspect-[55/85] rounded-photo" />
      <div className="flex h-[37.5px] flex-col justify-between px-0.5 py-1">
        <Skeleton className="h-3 w-4/5" />
        <Skeleton className="h-2.5 w-3/5" />
      </div>
      {withAction && <Skeleton className="h-[70px]" />}
    </li>
  );
}

export function CardGridSkeleton({
  count = 12,
  withAction = false,
  density = "full",
}: {
  count?: number;
  withAction?: boolean;
  density?: CardGridDensity;
}) {
  return (
    <CardGrid density={density}>
      {Array.from({ length: count }, (_, i) => (
        <CardTileSkeleton key={i} withAction={withAction} />
      ))}
    </CardGrid>
  );
}

export function CollectionSkeleton({ catalog = false }: { catalog?: boolean }) {
  return (
    <div className="grid grid-cols-1 gap-8 md:grid-cols-[16rem_1fr]">
      <Skeleton className="hidden h-96 rounded-panel md:block" />
      <CardGridSkeleton count={12} density="aside" withAction={catalog} />
    </div>
  );
}
