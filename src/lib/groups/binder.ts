import { compareAlbumsByRelease } from "@/lib/catalog/album-date";
import { memberLabel } from "@/lib/catalog/display";
import { isUuid } from "@/lib/catalog/validation";
import { MAX_TAG_FILTERS, parseUuidList, type RawSearchParams } from "@/lib/collection/params";
import type { GroupCard } from "@/lib/types/card";

/** Метадані альбому, потрібні сторінці гурту. */
export type AlbumMeta = {
  id: string;
  title: string;
  year: number | null;
  release_date: string | null;
  cover_path: string | null;
};

export type GroupPageParams = {
  memberId: string | null;
  albumId: string | "none" | null;
  /** Фільтр тегів: «будь-який із вибраних»; порядок довільний, `groupHref` сортує. */
  tagIds: string[];
};

function first(raw: RawSearchParams, key: string): string | null {
  const v = Object.prototype.hasOwnProperty.call(raw, key) ? raw[key] : undefined;
  const f = Array.isArray(v) ? v[0] : v;
  return typeof f === "string" ? f : null;
}

/** `?member=<uuid>&album=<uuid|none>&tag=<uuid>…`: перше значення (теги — усі валідні), uuid -> нижній регістр, інакше null. Не кидає. */
export function parseGroupPageParams(raw: RawSearchParams): GroupPageParams {
  const m = first(raw, "member");
  const a = first(raw, "album");
  return {
    memberId: m !== null && isUuid(m) ? m.toLowerCase() : null,
    albumId: a === "none" ? "none" : a !== null && isUuid(a) ? a.toLowerCase() : null,
    // hasOwnProperty: не читаємо `tag` з прототипа (як і `first` для member/album).
    tagIds: Object.prototype.hasOwnProperty.call(raw, "tag") ? parseUuidList(raw.tag, MAX_TAG_FILTERS) : [],
  };
}

/** Прибирає значення, яких немає в картках гурту. Для соло учасниця ігнорується. */
export function sanitizeGroupPageParams(
  p: GroupPageParams,
  known: {
    memberIds: ReadonlySet<string>;
    albumIds: ReadonlySet<string>;
    tagIds: ReadonlySet<string>;
    hasNoAlbum: boolean;
    isSolo: boolean;
  },
): GroupPageParams {
  const memberId = !known.isSolo && p.memberId && known.memberIds.has(p.memberId) ? p.memberId : null;
  let albumId: GroupPageParams["albumId"] = null;
  if (p.albumId === "none") albumId = known.hasNoAlbum ? "none" : null;
  else if (p.albumId && known.albumIds.has(p.albumId)) albumId = p.albumId;
  return { memberId, albumId, tagIds: p.tagIds.filter((t) => known.tagIds.has(t)) };
}

/** null — усі; інакше лише картки учасниці (без «Уся група»). */
export function filterByMember(cards: GroupCard[], memberId: string | null): GroupCard[] {
  return memberId ? cards.filter((c) => c.members.some((m) => m.id === memberId)) : cards;
}

/** Рахує лише have і shipping (wishlist ніде не враховується). */
export function countStatuses(cards: GroupCard[]): { have: number; shipping: number } {
  let have = 0;
  let shipping = 0;
  for (const c of cards) {
    if (c.status === "have") have++;
    else if (c.status === "shipping") shipping++;
  }
  return { have, shipping };
}

/** Підпис учасниць (одна, юніт «Yeji, Yuna»; uk; уся група — в кінці) -> підпис (uk) -> id. */
export function compareCardsInAlbum(a: GroupCard, b: GroupCard): number {
  const am = memberLabel(a.members);
  const bm = memberLabel(b.members);
  if (am !== bm) {
    if (am === null) return 1;
    if (bm === null) return -1;
    const c = am.localeCompare(bm, "uk");
    if (c !== 0) return c;
  }
  const byCaption = a.caption.localeCompare(b.caption, "uk");
  if (byCaption !== 0) return byCaption;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export type SectionAlbum = {
  id: string;
  title: string;
  year: number | null;
  cover_path: string | null;
};

export type AlbumSection = {
  key: string | "none";
  album: SectionAlbum | null;
  cards: GroupCard[];
  have: number;
  shipping: number;
};

/** Альбоми, що є в картках, у порядку релізу; метаданих немає — fallback на назву з картки. */
function orderedAlbums(cards: GroupCard[], meta: ReadonlyMap<string, AlbumMeta>) {
  const seen = new Map<string, AlbumMeta>();
  for (const c of cards) {
    if (!c.album_id || seen.has(c.album_id)) continue;
    seen.set(
      c.album_id,
      meta.get(c.album_id) ?? {
        id: c.album_id,
        title: c.album_title ?? "Без назви",
        year: null,
        release_date: null,
        cover_path: null,
      },
    );
  }
  return [...seen.values()].sort(compareAlbumsByRelease);
}

const toSectionAlbum = (a: AlbumMeta): SectionAlbum => ({
  id: a.id,
  title: a.title,
  year: a.year,
  cover_path: a.cover_path,
});

/** Секції: «Інше» (без альбому) завжди перша, далі альбоми від новіших до старіших. Порожні не повертає. */
export function buildAlbumSections(
  cards: GroupCard[],
  albumMeta: ReadonlyMap<string, AlbumMeta>,
): AlbumSection[] {
  const sections: AlbumSection[] = orderedAlbums(cards, albumMeta).map((a) => {
    const own = cards.filter((c) => c.album_id === a.id).sort(compareCardsInAlbum);
    return { key: a.id, album: toSectionAlbum(a), cards: own, ...countStatuses(own) };
  });
  const none = cards.filter((c) => !c.album_id).sort(compareCardsInAlbum);
  if (none.length > 0) sections.unshift({ key: "none", album: null, cards: none, ...countStatuses(none) });
  return sections;
}

export type AlbumPanelItem = {
  key: string | "none";
  album: SectionAlbum | null;
  have: number;
  shipping: number;
  /** За поточним фільтром учасниці карток немає. */
  dimmed: boolean;
};

/**
 * Панель альбомів: альбоми з усіх карток гурту (рішення 3), лічильники — з відфільтрованих.
 * «Інше» — перший і лише за наявності таких карток.
 */
export function buildAlbumPanel(
  allCards: GroupCard[],
  filteredCards: GroupCard[],
  albumMeta: ReadonlyMap<string, AlbumMeta>,
): AlbumPanelItem[] {
  const items: AlbumPanelItem[] = orderedAlbums(allCards, albumMeta).map((a) => {
    const own = filteredCards.filter((c) => c.album_id === a.id);
    return { key: a.id, album: toSectionAlbum(a), ...countStatuses(own), dimmed: own.length === 0 };
  });
  if (allCards.some((c) => !c.album_id)) {
    const own = filteredCards.filter((c) => !c.album_id);
    items.unshift({ key: "none", album: null, ...countStatuses(own), dimmed: own.length === 0 });
  }
  return items;
}

export type MemberChip = { id: string; name: string; photo_path: string | null; have: number };

/** Чипи учасниць: лише ті, що є в картках; за іменем (uk). Юніт-картка дає +1 кожній своїй учасниці. Картки «Уся група» чипа не дають. */
export function buildMemberChips(
  cards: GroupCard[],
  members: { id: string; photo_path: string | null }[],
): MemberChip[] {
  const photos = new Map(members.map((m) => [m.id, m.photo_path]));
  const chips = new Map<string, MemberChip>();
  for (const c of cards) {
    for (const m of c.members) {
      const chip =
        chips.get(m.id) ?? { id: m.id, name: m.name, photo_path: photos.get(m.id) ?? null, have: 0 };
      if (c.status === "have") chip.have++;
      chips.set(m.id, chip);
    }
  }
  return [...chips.values()].sort(
    (a, b) => a.name.localeCompare(b.name, "uk") || (a.id < b.id ? -1 : 1),
  );
}
