function ChartSkeleton() {
  return (
    <div className="flex flex-col gap-6 sm:flex-row">
      <div className="size-60 shrink-0 animate-pulse rounded-full bg-zinc-100" />
      <div className="flex-1 space-y-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-5 animate-pulse rounded bg-zinc-100" />
        ))}
      </div>
    </div>
  );
}

function TilesSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="aspect-[55/85] animate-pulse rounded-md bg-zinc-100" />
      ))}
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div className="space-y-8">
      <div className="flex items-center gap-4">
        <div className="size-24 animate-pulse rounded-full bg-zinc-100" />
        <div className="h-12 w-56 animate-pulse rounded-md bg-zinc-100" />
      </div>
      <ChartSkeleton />
      <TilesSkeleton />
    </div>
  );
}

export function GroupStatsSkeleton() {
  return (
    <div className="space-y-8">
      <div className="h-12 w-64 animate-pulse rounded-md bg-zinc-100" />
      <div className="grid gap-8 md:grid-cols-2">
        <ChartSkeleton />
        <ChartSkeleton />
      </div>
    </div>
  );
}
