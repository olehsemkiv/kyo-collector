export function FriendsListSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="mb-2 px-2 text-sm font-semibold text-zinc-900">Друзі</div>
      <div className="space-y-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex animate-pulse items-center gap-3 px-2">
          <div className="size-8 rounded-full bg-zinc-100" />
          <div className="flex-1 space-y-1.5">
            <div className="h-3 w-24 rounded bg-zinc-100" />
            <div className="h-2.5 w-16 rounded bg-zinc-100" />
          </div>
        </div>
      ))}
      </div>
    </div>
  );
}

export function FriendsBarSkeleton() {
  return <div className="h-10 animate-pulse border-b border-zinc-200 bg-zinc-50 xl:hidden" />;
}
