import Link from "next/link";
import { Avatar } from "@/components/avatar";
import { CatalogImage } from "@/components/catalog-image";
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
  const tabClass = (active: boolean) =>
    `border-b-2 px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 ${
      active
        ? "border-zinc-900 font-medium text-zinc-900"
        : "border-transparent text-zinc-600 hover:text-zinc-900"
    }`;
  return (
    <header className="space-y-4">
      <PeopleSwitcher options={switcher} label="Чиї гурти" />
      {!isOwner && (
        <Link
          href={profileHref(owner.username)}
          className="inline-flex items-center gap-2 text-sm text-zinc-700 underline"
        >
          <Avatar url={owner.avatar_url} name={owner.display_name} size={24} alt="" />
          Профіль {owner.display_name}
        </Link>
      )}
      <div className="flex items-center gap-4">
        {group.kind === "solo" && group.solo_photo_path && (
          <CatalogImage path={group.solo_photo_path} alt={group.name} sizes="64px" className="size-16" />
        )}
        <div className="min-w-0 space-y-1">
          <h1 className="break-words text-2xl font-semibold text-zinc-900">{group.name}</h1>
          {counts && (
            <p className="text-sm text-zinc-700">
              {who} {counts.have} {plural(counts.have, CARD_FORMS)} {what}
              {counts.shipping > 0 && ` · ${counts.shipping} в дорозі`}
            </p>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200">
        <nav aria-label="Розділи гурту" className="flex gap-1">
          <Link
            href={groupHref(basePath, group.id)}
            aria-current={tab === "cards" ? "page" : undefined}
            className={tabClass(tab === "cards")}
          >
            Картки
          </Link>
          <Link
            href={groupStatsHref(basePath, group.id)}
            aria-current={tab === "stats" ? "page" : undefined}
            className={tabClass(tab === "stats")}
          >
            Статистика
          </Link>
        </nav>
        <Link href={`/add/catalog?group=${group.id}`} className="text-sm text-zinc-600 underline">
          Керувати гуртом у каталозі
        </Link>
      </div>
    </header>
  );
}
