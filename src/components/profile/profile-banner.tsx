import { useId } from "react";
import Image from "next/image";
import Link from "next/link";
import { GalleryVerticalEnd, LayoutTemplate, Pencil, SquarePlus, UsersRound } from "lucide-react";
import { buttonClasses, type ButtonVariant } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { catalogPublicUrl, isCatalogPath } from "@/lib/catalog/images";
import { collectionHrefFor, groupsBaseHref } from "@/lib/friends/links";
import type { ProfileFavorites as Favorites } from "@/lib/profile/favorites";
import { templatesBaseHref } from "@/lib/templates/links";
import type { Profile } from "@/lib/types/profile";
import { ProfileFavorites } from "./profile-favorites";
import { ProfilePortrait } from "./profile-portrait";

const CHIP =
  "inline-flex items-center rounded-full border border-hero-line bg-hero-fg/10 px-2.5 py-0.5 text-xs text-hero-fg";
const ACTION = "h-11 gap-1.5 px-2 text-[13px] md:gap-2 md:px-5 md:text-sm";

/**
 * Банер профілю: портрет, чипи, ім'я (єдиний h1), улюблені, три кнопки (Колекція / Гурти / Темплейти).
 * Темний в обох темах (токени hero-*). Фон — розмита обкладинка улюбленого альбому або градієнт.
 */
export function ProfileBanner({
  owner,
  isOwner,
  favorites,
}: {
  owner: Profile;
  isOwner: boolean;
  favorites: Favorites;
}) {
  const h1Id = useId();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cover = favorites.album?.cover_path ?? null;
  const coverSrc =
    cover && supabaseUrl && isCatalogPath(cover) ? catalogPublicUrl(supabaseUrl, cover) : null;
  const username = isOwner ? null : owner.username;
  const since = new Date(owner.created_at).getUTCFullYear();

  const actions: { href: string; label: string; icon: typeof UsersRound; variant: ButtonVariant }[] = [
    { href: collectionHrefFor(isOwner, owner.username), label: "Колекція", icon: GalleryVerticalEnd, variant: "primary" },
    { href: groupsBaseHref(username), label: "Гурти", icon: UsersRound, variant: "glass" },
    { href: templatesBaseHref(username), label: "Темплейти", icon: LayoutTemplate, variant: "glass" },
  ];

  return (
    <header
      aria-labelledby={h1Id}
      className="hero-bg relative isolate overflow-hidden rounded-panel border border-hero-line text-hero-fg [--focus:var(--hero-focus)]"
    >
      {coverSrc && (
        <div aria-hidden="true" className="absolute inset-0 -z-20">
          <Image
            src={coverSrc}
            alt=""
            fill
            unoptimized
            sizes="100vw"
            className="scale-110 object-cover blur-2xl"
          />
        </div>
      )}
      {coverSrc && <div aria-hidden="true" className="hero-scrim absolute inset-0 -z-10" />}

      <div className="relative flex flex-col items-center gap-5 p-5 pb-6 text-center md:flex-row md:items-stretch md:gap-8 md:p-8 md:text-left">
        <ProfilePortrait url={owner.avatar_url} name={owner.display_name} />

        <div className="flex min-w-0 flex-1 flex-col items-center gap-4 md:items-start md:justify-between md:gap-5">
          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap justify-center gap-2 md:justify-start">
              <span className={CHIP}>@{owner.username}</span>
              <span className={CHIP}>З нами з {since}</span>
            </div>
            <h1
              id={h1Id}
              title={owner.display_name}
              className="line-clamp-2 font-display text-[32px] leading-[1.05] font-bold tracking-[-0.01em] break-words text-hero-fg md:text-[44px] xl:text-[60px]"
            >
              {owner.display_name}
            </h1>
          </div>

          <ProfileFavorites
            favorites={favorites}
            groupsBase={groupsBaseHref(username)}
            isOwner={isOwner}
          />

          <div className="grid w-full grid-cols-3 gap-2 md:flex md:flex-wrap md:items-center">
            {actions.map((a) => (
              <Link key={a.label} href={a.href} className={buttonClasses({ variant: a.variant, className: ACTION })}>
                <a.icon size={16} strokeWidth={1.75} aria-hidden="true" className="hidden md:block" />
                {a.label}
              </Link>
            ))}
            {isOwner && (
              <Link
                href="/add"
                aria-label="Додати картку"
                className={cn(
                  buttonClasses({ variant: "glass", className: "size-11 px-0" }),
                  "hidden md:inline-flex",
                )}
              >
                <SquarePlus size={16} strokeWidth={1.75} aria-hidden="true" />
              </Link>
            )}
            {isOwner && (
              <Link
                href="/settings"
                aria-label="Редагувати профіль"
                className={cn(
                  buttonClasses({ variant: "glass", size: "sm", className: "max-md:size-11 max-md:px-0" }),
                  "max-md:absolute max-md:top-3 max-md:right-3 md:ml-auto",
                )}
              >
                <Pencil size={16} strokeWidth={1.75} aria-hidden="true" />
                <span className="hidden md:inline">Редагувати</span>
              </Link>
            )}
          </div>
        </div>
      </div>

    </header>
  );
}
