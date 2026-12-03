import Link from "next/link";
import { notFound } from "next/navigation";
import { GalleryVerticalEnd, Plus, UserRound } from "lucide-react";
import { requireUser } from "@/lib/auth/dal";
import type { RawSearchParams } from "@/lib/collection/params";
import { friendCollectionHref, profileHref } from "@/lib/friends/links";
import { parseUsernameSegment } from "@/lib/friends/params";
import { getProfileByUsername } from "@/lib/profile/queries";
import { Avatar } from "@/components/avatar";
import { CollectionView } from "@/components/collection/collection-view";
import { buttonClasses } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";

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
    <div>
      {isOwner ? (
        <PageHeader
          icon={GalleryVerticalEnd}
          title="Моя колекція"
          actions={
            <Link href="/add" className={buttonClasses()}>
              <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
              Додати картку
            </Link>
          }
        />
      ) : (
        <PageHeader
          icon={GalleryVerticalEnd}
          leading={<Avatar url={owner.avatar_url} name={owner.display_name} size={48} alt="" />}
          title={`Колекція ${owner.display_name}`}
          actions={
            <Link href={profileHref(owner.username)} className={buttonClasses({ variant: "secondary" })}>
              <UserRound size={16} strokeWidth={1.75} aria-hidden="true" />
              Профіль
            </Link>
          }
        />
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
