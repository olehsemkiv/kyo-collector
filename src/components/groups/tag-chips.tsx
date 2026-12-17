import { Check } from "lucide-react";
import { MAX_TAG_FILTERS } from "@/lib/collection/params";
import { Chip } from "@/components/ui/chip";
import { TagChipsMore } from "./tag-chips-more";
import { groupHref } from "@/lib/friends/links";
import { splitTagChips, toggleTag, type TagChip } from "@/lib/groups/tag-filter";
import { CARD_FORMS, plural } from "@/lib/stats/slices";
import { cn } from "@/components/ui/cn";

const NO_SYSTEM: ReadonlySet<string> = new Set();

/** Фільтр тегів сторінки гурту: «будь-який із вибраних», посилання зберігають учасницю й альбом. */
export function TagChips({
  chips,
  basePath,
  groupId,
  memberId,
  albumId,
  tagIds,
  systemIds = NO_SYSTEM,
}: {
  chips: TagChip[];
  /** Основні теги фільтра (Альбом, POB, Other): завжди видимі. */
  systemIds?: ReadonlySet<string>;
  basePath: string;
  groupId: string;
  memberId: string | null;
  albumId: string | null;
  tagIds: string[];
}) {
  if (chips.length === 0) return null;
  const { visible, hidden } = splitTagChips(chips, tagIds, systemIds);
  const renderChip = (c: TagChip) => {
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
  };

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
        {visible.map(renderChip)}
        {hidden.length > 0 && (
          <TagChipsMore label={`Ще ${hidden.length} ${pluralTags(hidden.length)}`}>{hidden.map(renderChip)}</TagChipsMore>
        )}
      </ul>
    </nav>
  );
}

function pluralTags(n: number): string {
  const m100 = n % 100;
  const m10 = n % 10;
  if (m100 >= 11 && m100 <= 14) return "тегів";
  if (m10 === 1) return "тег";
  if (m10 >= 2 && m10 <= 4) return "теги";
  return "тегів";
}
