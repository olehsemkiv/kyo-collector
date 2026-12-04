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

function PanelSkeleton({ children }: { children: React.ReactNode }) {
  return <div className="space-y-4 rounded-panel border border-line bg-surface p-4 md:p-5">{children}</div>;
}

export function ProfileSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col items-center gap-5 rounded-panel border border-line bg-surface p-5 md:min-h-[296px] md:flex-row md:items-stretch md:gap-8 md:p-8">
        <Skeleton className="aspect-[5/7] w-33 shrink-0 rounded-tile md:w-40 xl:w-50" />
        <div className="w-full flex-1 space-y-4">
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-14 w-full max-w-md" />
          <Skeleton className="h-8 w-72 max-w-full" />
          <Skeleton className="h-11 w-full max-w-sm" />
        </div>
      </div>
      <Skeleton className="h-20 rounded-panel" />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] xl:items-start">
        <PanelSkeleton>
          <Skeleton className="h-6 w-48" />
          <ChartSkeleton />
        </PanelSkeleton>
        <Skeleton className="h-96 rounded-panel" />
      </div>
      <PanelSkeleton>
        <Skeleton className="h-6 w-40" />
        <CardGridSkeleton count={12} />
      </PanelSkeleton>
    </div>
  );
}

export function GroupStatsSkeleton() {
  return (
    <div className="space-y-8">
      <Skeleton className="h-12 w-64" />
      <div className="grid gap-6 md:grid-cols-2">
        <PanelSkeleton>
          <ChartSkeleton />
        </PanelSkeleton>
        <PanelSkeleton>
          <ChartSkeleton />
        </PanelSkeleton>
      </div>
    </div>
  );
}
