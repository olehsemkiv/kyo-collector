import Link from "next/link";
import { CatalogImage } from "@/components/catalog-image";
import { albumYearLabel } from "@/lib/catalog/album-date";
import { groupHref } from "@/lib/friends/links";
import type { AlbumPanelItem } from "@/lib/groups/binder";

export function AlbumPanel({
  items,
  basePath,
  groupId,
  memberId,
  selected,
  totalHave,
}: {
  items: AlbumPanelItem[];
  basePath: string;
  groupId: string;
  memberId: string | null;
  /** Обраний альбом: uuid, 'none' або null (усі). */
  selected: string | null;
  totalHave: number;
}) {
  const item = (active: boolean, dimmed: boolean) =>
    `focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900 flex w-28 shrink-0 snap-start flex-col items-center gap-1 rounded-md border p-2 text-center lg:w-auto lg:flex-row lg:gap-3 lg:text-left ${
      active ? "border-zinc-900 bg-zinc-50" : "border-transparent hover:bg-zinc-50"
    } ${dimmed ? "opacity-50" : ""}`;
  return (
    <nav
      aria-label="Альбоми"
      className="lg:order-last lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto"
    >
      <ul className="flex snap-x gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
        <li className="shrink-0">
          <Link
            href={groupHref(basePath, groupId, { memberId })}
            aria-current={selected === null ? "page" : undefined}
            className={item(selected === null, false)}
          >
            <span className="text-sm font-medium text-zinc-900">Усі альбоми</span>
            <span className="text-xs text-zinc-500">{totalHave}</span>
          </Link>
        </li>
        {items.map((p) => (
          <li key={p.key} className="shrink-0">
            <Link
              href={groupHref(basePath, groupId, { memberId, albumId: p.key })}
              aria-current={selected === p.key ? "page" : undefined}
              className={item(selected === p.key, p.dimmed)}
            >
              {p.album ? (
                <CatalogImage path={p.album.cover_path} alt="" sizes="48px" className="size-12" />
              ) : (
                <span className="flex size-12 shrink-0 items-center justify-center rounded-md bg-zinc-100 text-zinc-400">
                  ∅
                </span>
              )}
              <span className="min-w-0">
                <span className="line-clamp-2 block break-words text-sm text-zinc-900">
                  {p.album ? p.album.title : "Без альбому"}
                </span>
                <span className="block text-xs text-zinc-500">
                  {p.album && albumYearLabel(p.album) && `${albumYearLabel(p.album)} · `}
                  {p.have}
                  {p.shipping > 0 && ` +${p.shipping} в дорозі`}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
