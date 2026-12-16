import { CatalogImage } from "@/components/catalog-image";
import { Chip } from "@/components/ui/chip";
import { groupHref } from "@/lib/friends/links";
import type { MemberChip } from "@/lib/groups/binder";
import { CARD_FORMS, plural } from "@/lib/stats/slices";

export function MemberChips({
  chips,
  basePath,
  groupId,
  memberId,
  albumId,
  tagIds,
}: {
  chips: MemberChip[];
  basePath: string;
  groupId: string;
  memberId: string | null;
  albumId: string | null;
  tagIds: string[];
}) {
  if (chips.length === 0) return null;
  return (
    <nav aria-label="Учасниці">
      {/* -m-1.5 p-1.5: місце для кільця фокусу, яке інакше обрізає scroll-контейнер */}
      <ul className="-m-1.5 flex gap-2 overflow-x-auto p-1.5 sm:flex-wrap sm:overflow-visible">
        <li className="shrink-0">
          <Chip
            href={groupHref(basePath, groupId, { albumId, tagIds })}
            scroll={false}
            selected={memberId === null}
            className="h-9 text-sm"
          >
            Усі
          </Chip>
        </li>
        {chips.map((c) => (
          <li key={c.id} className="shrink-0">
            <Chip
              href={groupHref(basePath, groupId, { memberId: c.id, albumId, tagIds })}
              scroll={false}
              selected={memberId === c.id}
              count={c.have}
              countLabel={`${c.have} ${plural(c.have, CARD_FORMS)}`}
              className="h-9 text-sm whitespace-nowrap"
            >
              {c.photo_path && (
                <CatalogImage path={c.photo_path} alt="" sizes="24px" className="size-6 rounded-full!" />
              )}
              {c.name}
            </Chip>
          </li>
        ))}
      </ul>
    </nav>
  );
}
