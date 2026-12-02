import { requireUser } from "@/lib/auth/dal";
import type { RawSearchParams } from "@/lib/collection/params";
import { CollectionView } from "@/components/collection/collection-view";

export async function CatalogBrowse({
  searchParams,
}: {
  searchParams: Promise<RawSearchParams>;
}) {
  const user = await requireUser();
  const rawParams = await searchParams;
  return (
    <CollectionView
      ownerId={user.id}
      basePath="/catalog"
      rawParams={rawParams}
      isOwner={false}
      catalog={{ userId: user.id }}
    />
  );
}
