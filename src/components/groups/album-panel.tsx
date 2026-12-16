import Link from "next/link";
import { NoAlbumTile } from "@/components/ui/no-album-tile";
import { cn } from "@/components/ui/cn";
import { CatalogImage } from "@/components/catalog-image";
import { albumYearLabel } from "@/lib/catalog/album-date";
import { NO_ALBUM_LABEL } from "@/lib/catalog/display";
import { groupHref } from "@/lib/friends/links";
import type { AlbumPanelItem } from "@/lib/groups/binder";

export function AlbumPanel({
  items,
  basePath,
  groupId,
  memberId,
  selected,
  totalHave,
  tagIds,
}: {
  items: AlbumPanelItem[];
  basePath: string;
  groupId: string;
  memberId: string | null;
  /** Обраний альбом: uuid, 'none' або null (усі). */
  selected: string | null;
  totalHave: number;
  tagIds: string[];
}) {
  const item = (active: boolean, dimmed: boolean) =>
    cn(
      "flex w-28 shrink-0 snap-start flex-col items-center gap-1 rounded-tile border p-2 text-center interactive focus-visible:focus-ring lg:w-auto lg:flex-row lg:gap-3 lg:text-left",
      active ? "border-accent bg-accent-soft" : "border-transparent hover:bg-surface-2",
      dimmed && "opacity-50",
    );
  return (
    <nav
      aria-label="Альбоми"
      className="rounded-panel border border-line bg-surface p-2 lg:order-last lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:overflow-y-auto"
    >
      <ul className="-m-1 flex snap-x gap-2 overflow-x-auto p-1 lg:flex-col lg:overflow-visible">
        <li className="shrink-0">
          <Link
            href={groupHref(basePath, groupId, { memberId, tagIds })}
            aria-current={selected === null ? "page" : undefined}
            className={item(selected === null, false)}
          >
            <span className={cn("text-sm font-medium", selected === null ? "text-accent-ink" : "text-fg")}>
              Усі альбоми
            </span>
            <span className="text-xs text-muted tabular-nums">{totalHave}</span>
          </Link>
        </li>
        {items.map((p) => (
          <li key={p.key} className="shrink-0">
            <Link
              href={groupHref(basePath, groupId, { memberId, albumId: p.key, tagIds })}
              aria-current={selected === p.key ? "page" : undefined}
              className={item(selected === p.key, p.dimmed)}
            >
              {p.album ? (
                <CatalogImage path={p.album.cover_path} alt="" sizes="48px" className="size-12" />
              ) : (
                <NoAlbumTile size="md" />
              )}
              <span className="min-w-0">
                <span className="line-clamp-2 block break-words text-sm text-fg">
                  {p.album ? p.album.title : NO_ALBUM_LABEL}
                </span>
                <span className="block text-xs text-muted tabular-nums">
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
