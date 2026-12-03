import { Skeleton } from "@/components/ui/skeleton";
import { CardGridSkeleton } from "@/components/collection/collection-skeleton";

function ChartSkeleton() {
  return (
    <div className="flex flex-col gap-6 sm:flex-row">
      <Skeleton className="size-60 shrink-0 rounded-full" />
      <div className="flex-1 space-y-2">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-5" />
        ))}
      </div>
    </div>
  );
}

function TilesSkeleton() {
  return <CardGridSkeleton count={12} />;
}

export function ProfileSkeleton() {
  return (
    <div className="space-y-8">
      <div className="flex items-center gap-4">
        <Skeleton className="size-24 rounded-full" />
        <Skeleton className="h-12 w-56" />
      </div>
      <ChartSkeleton />
      <TilesSkeleton />
    </div>
  );
}

export function GroupStatsSkeleton() {
  return (
    <div className="space-y-8">
      <Skeleton className="h-12 w-64" />
      <div className="grid gap-8 md:grid-cols-2">
        <ChartSkeleton />
        <ChartSkeleton />
      </div>
    </div>
  );
}
