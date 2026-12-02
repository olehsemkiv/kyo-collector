import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/dal";
import type { RawSearchParams } from "@/lib/collection/params";
import { friendCollectionHref, profileHref } from "@/lib/friends/links";
import { parseUsernameSegment } from "@/lib/friends/params";
import { getProfileByUsername } from "@/lib/profile/queries";
import { Avatar } from "@/components/avatar";
import { CollectionView } from "@/components/collection/collection-view";

export async function UserCollectionContent({
  params,
  searchParams,
}: {
  params: Promise<{ username: string }>;
  searchParams: Promise<RawSearchParams>;
}) {
  const user = await requireUser();
  const username = parseUsernameSegment((await params).username);
  if (!username) notFound();
  const owner = await getProfileByUsername(username);
  if (!owner) notFound();
  const isOwner = owner.id === user.id;
  const rawParams = await searchParams;

  return (
    <div className="space-y-6">
      {isOwner ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold text-zinc-900">Моя колекція</h1>
          <Link
            href="/cards/new"
            className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700"
          >
            Додати картку
          </Link>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Avatar url={owner.avatar_url} name={owner.display_name} size={40} alt="" />
          <h1 className="min-w-0 break-words text-2xl font-semibold text-zinc-900">
            Колекція {owner.display_name}
          </h1>
          <Link href={profileHref(owner.username)} className="text-sm text-zinc-600 underline">
            ← Профіль
          </Link>
        </div>
      )}
      <CollectionView
        ownerId={owner.id}
        basePath={friendCollectionHref(owner.username)}
        rawParams={rawParams}
        isOwner={isOwner}
        ownerName={owner.display_name}
        fromUsername={isOwner ? undefined : owner.username}
      />
    </div>
  );
}
