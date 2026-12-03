import Link from "next/link";
import { Settings2, UserRound, UsersRound } from "lucide-react";
import { Avatar } from "@/components/avatar";
import { CatalogImage } from "@/components/catalog-image";
import { buttonClasses } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { PillTabs } from "@/components/ui/pill-tabs";
import { groupHref, groupStatsHref, profileHref } from "@/lib/friends/links";
import { CARD_FORMS, plural } from "@/lib/stats/slices";
import type { Profile } from "@/lib/types/profile";
import { PeopleSwitcher, type PersonOption } from "./people-switcher";

export function GroupHeader({
  group,
  owner,
  isOwner,
  basePath,
  tab,
  counts,
  switcher,
}: {
  group: { id: string; name: string; kind: "group" | "solo"; solo_photo_path: string | null };
  owner: Pick<Profile, "username" | "display_name" | "avatar_url">;
  isOwner: boolean;
  basePath: string;
  tab: "cards" | "stats";
  /** Лише на вкладці карток; на статистиці рядок із підсумком малює сама статистика. */
  counts?: { have: number; shipping: number };
  switcher: PersonOption[];
}) {
  const what = group.kind === "solo" ? "цього виконавця" : "цього гурту";
  const who = isOwner ? "У вас" : `У ${owner.display_name}`;
  const hasPhoto = group.kind === "solo" && group.solo_photo_path;
  return (
    <header>
      {switcher.length > 1 && (
        <div className="mb-4">
          <PeopleSwitcher options={switcher} label="Чиї гурти" />
        </div>
      )}
      {!isOwner && (
        <Link
          href={profileHref(owner.username)}
          className={buttonClasses({ variant: "ghost", size: "sm", className: "mb-4 -ml-3" })}
        >
          <Avatar url={owner.avatar_url} name={owner.display_name} size={22} alt="" />
          Профіль {owner.display_name}
        </Link>
      )}
      <PageHeader
        className="mb-4"
        icon={group.kind === "solo" ? UserRound : UsersRound}
        leading={
          hasPhoto ? (
            <CatalogImage
              path={group.solo_photo_path}
              alt={group.name}
              sizes="48px"
              className="size-12 rounded-tile!"
            />
          ) : undefined
        }
        title={group.name}
        description={
          counts
            ? `${who} ${counts.have} ${plural(counts.have, CARD_FORMS)} ${what}${counts.shipping > 0 ? ` · ${counts.shipping} в дорозі` : ""}`
            : undefined
        }
        actions={
          <Link
            href={`/add/catalog?group=${group.id}`}
            className={buttonClasses({ variant: "secondary", size: "sm" })}
          >
            <Settings2 size={16} strokeWidth={1.75} aria-hidden="true" />
            Керувати гуртом у каталозі
          </Link>
        }
      />
      <PillTabs
        aria-label="Розділи гурту"
        items={[
          { href: groupHref(basePath, group.id), label: "Картки", current: tab === "cards" },
          { href: groupStatsHref(basePath, group.id), label: "Статистика", current: tab === "stats" },
        ]}
      />
    </header>
  );
}
