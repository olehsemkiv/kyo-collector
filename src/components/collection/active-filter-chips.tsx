import Link from "next/link";
import { Chip } from "@/components/ui/chip";
import { buildCollectionHref, resetFilters, type CollectionFilters } from "@/lib/collection/params";

type Named = { id: string; name: string };

export function ActiveFilterChips({
  basePath,
  filters,
  groups,
  members,
  albums,
  tags,
}: {
  basePath: string;
  filters: CollectionFilters;
  groups: Named[];
  members: Named[];
  albums: { id: string; title: string }[];
  tags: Named[];
}) {
  const chips: { key: string; label: string; href: string }[] = [];
  const href = (patch: Partial<CollectionFilters>) => buildCollectionHref(basePath, filters, patch);

  const group = groups.find((g) => g.id === filters.groupId);
  if (group) chips.push({ key: "group", label: `Група: ${group.name}`, href: href({ groupId: null }) });
  const member = members.find((m) => m.id === filters.memberId);
  if (member) chips.push({ key: "member", label: `Учасниця: ${member.name}`, href: href({ memberId: null }) });
  const album = albums.find((a) => a.id === filters.albumId);
  if (album) chips.push({ key: "album", label: `Альбом: ${album.title}`, href: href({ albumId: null }) });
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
          <span className="max-w-[16rem] truncate">{c.label}</span>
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
