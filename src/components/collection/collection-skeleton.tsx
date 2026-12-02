export function CollectionSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-8 md:grid-cols-[16rem_1fr]">
      <div className="hidden h-96 animate-pulse rounded-md bg-zinc-100 md:block" />
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} className="aspect-[55/85] animate-pulse rounded-md bg-zinc-100" />
        ))}
      </div>
    </div>
  );
}
