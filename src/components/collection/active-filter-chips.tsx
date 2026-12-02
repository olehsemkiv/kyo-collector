import Link from "next/link";
import { buildCollectionHref, resetFilters, type CollectionFilters } from "@/lib/collection/params";

type Named = { id: string; name: string };

const CHIP =
  "inline-flex items-center gap-1 rounded-full bg-zinc-100 px-3 py-1 text-xs text-zinc-700 hover:bg-zinc-200";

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
        <Link key={c.key} href={c.href} className={CHIP} aria-label={`Прибрати фільтр: ${c.label}`}>
          <span className="max-w-[16rem] truncate">{c.label}</span>
          <span aria-hidden="true">×</span>
        </Link>
      ))}
      {chips.length > 1 && (
        <Link
          href={buildCollectionHref(basePath, resetFilters(filters))}
          className="text-xs text-zinc-500 underline hover:text-zinc-800"
        >
          Скинути все
        </Link>
      )}
    </div>
  );
}
