import { Skeleton } from "@/components/ui/skeleton";

export function TemplatesSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-9 w-56" />
      <div className="@container">
        <div className="grid grid-cols-1 gap-4 @xl:grid-cols-2 @3xl:grid-cols-3 @6xl:grid-cols-4">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-80 rounded-tile" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function TemplateSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-12 w-72" />
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-72 rounded-panel" />
      ))}
    </div>
  );
}
