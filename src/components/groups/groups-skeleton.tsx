export function MyGroupsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="h-9 w-48 animate-pulse rounded-md bg-zinc-100" />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="aspect-square animate-pulse rounded-md bg-zinc-100" />
        ))}
      </div>
    </div>
  );
}

export function GroupBinderSkeleton() {
  return (
    <div className="space-y-6">
      <div className="h-12 w-64 animate-pulse rounded-md bg-zinc-100" />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="h-24 animate-pulse rounded-md bg-zinc-100 lg:order-last lg:h-96" />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="aspect-[55/85] animate-pulse rounded-md bg-zinc-100" />
          ))}
        </div>
      </div>
    </div>
  );
}
