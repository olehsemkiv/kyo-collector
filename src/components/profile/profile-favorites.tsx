import Link from "next/link";
import { CatalogImage } from "@/components/catalog-image";
import { cn } from "@/components/ui/cn";
import { groupHref } from "@/lib/friends/links";
import {
  favoriteAlbumLabel,
  favoriteMemberLabel,
  type ProfileFavorites as Favorites,
} from "@/lib/profile/favorites";

function Item({
  href,
  caption,
  value,
  path,
  round,
}: {
  href: string;
  caption: string;
  value: string;
  path: string | null;
  round: boolean;
}) {
  return (
    <Link
      href={href}
      className="group flex min-w-0 items-center gap-3 rounded-control focus-visible:focus-ring md:gap-4"
    >
      <CatalogImage
        path={path}
        alt=""
        fallbackLabel={value}
        sizes="72px"
        className={cn(
          "size-14 shrink-0 ring-1 ring-hero-line md:size-[4.5rem]",
          round ? "rounded-full" : "rounded-tile",
        )}
        fallbackTextClassName="text-sm"
      />
      <span className="flex min-w-0 flex-col gap-0.5 text-left">
        <span className="text-sm text-hero-muted">{caption}</span>
        <span
          title={value}
          className="truncate text-base font-semibold text-hero-fg group-hover:underline md:text-xl"
        >
          {value}
        </span>
      </span>
    </Link>
  );
}

/** Улюблені учасниця й альбом у банері. Пункт без значення не показується. */
export function ProfileFavorites({
  favorites,
  groupsBase,
  isOwner,
}: {
  favorites: Favorites;
  groupsBase: string;
  isOwner: boolean;
}) {
  const { member, album } = favorites;
  const showMember = member && member.group;
  const showAlbum = album && album.group;
  if (!showMember && !showAlbum) {
    if (!isOwner) return null;
    return (
      <Link
        href="/settings"
        className="text-sm text-hero-muted underline-offset-2 hover:text-hero-fg hover:underline focus-visible:focus-ring rounded-control"
      >
        Оберіть улюблену учасницю й альбом
      </Link>
    );
  }
  return (
    <div className="flex flex-wrap justify-center gap-x-10 gap-y-4 md:justify-start">
      {showMember && (
        <Item
          href={groupHref(groupsBase, member.group!.id, { memberId: member.id })}
          caption="Улюблена учасниця"
          value={favoriteMemberLabel(member)}
          path={member.photo_path}
          round
        />
      )}
      {showAlbum && (
        <Item
          href={groupHref(groupsBase, album.group!.id, { albumId: album.id })}
          caption="Улюблений альбом"
          value={favoriteAlbumLabel(album)}
          path={album.cover_path}
          round={false}
        />
      )}
    </div>
  );
}
