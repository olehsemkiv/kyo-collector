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
    <div className="space-y-8">
      <PanelSkeleton>
        <div className="flex items-center gap-4">
          <Skeleton className="size-22 rounded-full" />
          <Skeleton className="h-12 w-56" />
        </div>
      </PanelSkeleton>
      <PanelSkeleton>
        <Skeleton className="h-6 w-48" />
        <ChartSkeleton />
      </PanelSkeleton>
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
