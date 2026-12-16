import { Check } from "lucide-react";
import { MAX_TAG_FILTERS } from "@/lib/collection/params";
import { Chip } from "@/components/ui/chip";
import { groupHref } from "@/lib/friends/links";
import { toggleTag, type TagChip } from "@/lib/groups/tag-filter";
import { CARD_FORMS, plural } from "@/lib/stats/slices";
import { cn } from "@/components/ui/cn";

/** Фільтр тегів сторінки гурту: «будь-який із вибраних», посилання зберігають учасницю й альбом. */
export function TagChips({
  chips,
  basePath,
  groupId,
  memberId,
  albumId,
  tagIds,
}: {
  chips: TagChip[];
  basePath: string;
  groupId: string;
  memberId: string | null;
  albumId: string | null;
  tagIds: string[];
}) {
  if (chips.length === 0) return null;
  return (
    <nav aria-label="Теги (будь-який із вибраних)">
      <ul className="-m-1.5 flex gap-2 overflow-x-auto p-1.5 sm:flex-wrap sm:overflow-visible">
        <li className="shrink-0">
          <Chip
            href={groupHref(basePath, groupId, { memberId, albumId })}
            scroll={false}
            selected={tagIds.length === 0}
            className="h-9 text-sm"
          >
            Усі теги
          </Chip>
        </li>
        {chips.map((c) => {
          const on = tagIds.includes(c.id);
          const full = !on && tagIds.length >= MAX_TAG_FILTERS;
          return (
            <li key={c.id} className="shrink-0">
              <Chip
                href={groupHref(basePath, groupId, { memberId, albumId, tagIds: toggleTag(tagIds, c.id) })}
                scroll={false}
                active={on}
                count={c.have}
                countLabel={`${c.have} ${plural(c.have, CARD_FORMS)}`}
                className={cn("h-9 text-sm whitespace-nowrap", c.dimmed && !on && "opacity-50")}
              >
                {on && <Check aria-hidden="true" strokeWidth={2.5} className="size-3.5 shrink-0" />}
                <span className="max-w-[14rem] truncate" title={c.name}>
                  {c.name}
                </span>
                {on && <span className="sr-only">, вибрано</span>}
                {full && <span className="sr-only">, досягнуто ліміт вибраних тегів</span>}
                {c.dimmed && !on && <span className="sr-only">, немає за поточним фільтром</span>}
              </Chip>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
