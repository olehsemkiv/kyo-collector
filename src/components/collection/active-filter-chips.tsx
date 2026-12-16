import Link from "next/link";
import { Chip } from "@/components/ui/chip";
import { NO_ALBUM_LABEL } from "@/lib/catalog/display";
import type { FilterOptions } from "@/lib/collection/filter-options";
import {
  buildCollectionHref,
  resetFilters,
  withoutGroups,
  type CollectionFilters,
} from "@/lib/collection/params";

type Named = { id: string; name: string };

export function ActiveFilterChips({
  basePath,
  filters,
  options,
  tags,
}: {
  basePath: string;
  filters: CollectionFilters;
  options: FilterOptions;
  tags: Named[];
}) {
  const chips: { key: string; label: string; href: string }[] = [];
  const href = (patch: Partial<CollectionFilters>) => buildCollectionHref(basePath, filters, patch);
  const owner = {
    memberGroup: new Map(options.members.map((m) => [m.value, m.groupId])),
    albumGroup: new Map(options.albums.map((a) => [a.value, a.groupId])),
  };

  // Чип гурту прибирає гурт разом з його учасницями й альбомами; чип учасниці/альбому — лише своє значення.
  for (const id of filters.groupIds) {
    const group = options.groups.find((g) => g.value === id);
    if (!group) continue;
    chips.push({
      key: `group-${id}`,
      label: `Група: ${group.label}`,
      href: buildCollectionHref(basePath, withoutGroups(filters, [id], owner)),
    });
  }
  for (const id of filters.memberIds) {
    const member = options.members.find((m) => m.value === id);
    if (!member) continue;
    chips.push({
      key: `member-${id}`,
      label: `Учасниця: ${member.label}`,
      href: href({ memberIds: filters.memberIds.filter((m) => m !== id) }),
    });
  }
  for (const id of filters.albumIds) {
    const album = options.albums.find((a) => a.value === id);
    if (!album) continue;
    chips.push({
      key: `album-${id}`,
      label: `Альбом: ${album.label}`,
      href: href({ albumIds: filters.albumIds.filter((a) => a !== id) }),
    });
  }
  for (const gid of filters.noAlbumGroupIds) {
    const group = options.groups.find((g) => g.value === gid);
    chips.push({
      key: `album-none-${gid}`,
      label:
        filters.groupIds.length >= 2 && group ? `Альбом: ${NO_ALBUM_LABEL} · ${group.label}` : `Альбом: ${NO_ALBUM_LABEL}`,
      href: href({ noAlbumGroupIds: filters.noAlbumGroupIds.filter((g) => g !== gid) }),
    });
  }
  for (const id of filters.tagIds) {
    const tag = tags.find((t) => t.id === id);
    if (tag) {
      chips.push({
        key: `tag-${id}`,
        label: `Тег: ${tag.name}`,
        href: href({ tagIds: filters.tagIds.filter((t) => t !== id) }),
      });
    }
  }
  if (filters.q) chips.push({ key: "q", label: `Пошук: “${filters.q}”`, href: href({ q: null }) });
  if (filters.dup) chips.push({ key: "dup", label: "Дублікати", href: href({ dup: false }) });

  if (chips.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {chips.map((c) => (
        <Chip
          key={c.key}
          href={c.href}
          active
          removable
          aria-label={`Прибрати фільтр: ${c.label}`}
        >
          <span className="max-w-[16rem] truncate" title={c.label}>
            {c.label}
          </span>
        </Chip>
      ))}
      {chips.length > 1 && (
        <Link
          href={buildCollectionHref(basePath, resetFilters(filters))}
          className="rounded-control text-[13px] text-muted underline underline-offset-4 interactive hover:text-fg focus-visible:focus-ring"
        >
          Скинути все
        </Link>
      )}
    </div>
  );
}
