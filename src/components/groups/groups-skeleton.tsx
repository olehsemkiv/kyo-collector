import { CardGrid } from "@/components/ui/card-grid";
import { Skeleton } from "@/components/ui/skeleton";
import { CardGridSkeleton } from "@/components/collection/collection-skeleton";

export function MyGroupsSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-9 w-48" />
      <CardGrid>
        {Array.from({ length: 12 }, (_, i) => (
          <li key={i} aria-hidden="true" className="min-w-0 space-y-2 rounded-tile border border-line bg-surface p-2">
            <Skeleton className="aspect-square rounded-photo" />
            <Skeleton className="h-3.5 w-4/5" />
            <Skeleton className="h-3 w-2/5" />
          </li>
        ))}
      </CardGrid>
    </div>
  );
}

export function GroupBinderSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-12 w-64" />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <Skeleton className="h-24 rounded-panel lg:order-last lg:h-96" />
        <CardGridSkeleton count={12} density="aside" />
      </div>
    </div>
  );
}
