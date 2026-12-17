import { compareAlbumsByRelease } from "@/lib/catalog/album-date";
import { normalizeName } from "@/lib/catalog/validation";
import { NO_ALBUM_LABEL } from "@/lib/catalog/display";
import { TEMPLATE_LIMITS } from "@/lib/templates/limits";
import type { RuleItem, TemplateItem, TemplateSection } from "@/lib/types/template";

/** Розділи динамічного темплейту: за альбомом картки, новіші вгорі, «Інше» в кінці (без збереження в БД). */

export const NO_ALBUM_SECTION_ID = "none";
export const albumSectionId = (albumId: string) => `album:${albumId}`;

const byUk = (a: string, b: string) => a.localeCompare(b, "uk");

/** Підпис учасниць (uk); «Уся група» (null) — в кінці; далі підпис картки, далі id. Дзеркало `compareCardsInAlbum`. */
function compareRuleCards(a: RuleItem, b: RuleItem): number {
  if (a.member_names !== b.member_names) {
    if (a.member_names === null) return 1;
    if (b.member_names === null) return -1;
    const c = byUk(a.member_names, b.member_names);
    if (c !== 0) return c;
  }
  const byCaption = byUk(a.caption, b.caption);
  if (byCaption !== 0) return byCaption;
  return a.card_id < b.card_id ? -1 : a.card_id > b.card_id ? 1 : 0;
}

type Bucket = { id: string; section: TemplateSection; items: RuleItem[] };

function bucketsOf(items: readonly RuleItem[]): Bucket[] {
  const byAlbum = new Map<string, { album: RuleItem; items: RuleItem[] }>();
  const none: RuleItem[] = [];
  for (const it of items) {
    if (it.album_id === null) none.push(it);
    else {
      const b = byAlbum.get(it.album_id);
      if (b) b.items.push(it);
      else byAlbum.set(it.album_id, { album: it, items: [it] });
    }
  }
  const albums = [...byAlbum.values()].sort((a, b) =>
    compareAlbumsByRelease(
      { id: a.album.album_id!, title: a.album.album_title ?? "", year: a.album.album_year, release_date: a.album.album_release_date },
      { id: b.album.album_id!, title: b.album.album_title ?? "", year: b.album.album_year, release_date: b.album.album_release_date },
    ),
  );
  const out: Bucket[] = albums.map((b) => {
    const id = b.album.album_id!;
    const title = b.album.album_title ?? "";
    return {
      id: albumSectionId(id),
      section: {
        id: albumSectionId(id),
        title,
        position: 0,
        album: { id, title, year: b.album.album_year, cover_path: b.album.album_cover_path },
      },
      items: b.items.sort(compareRuleCards),
    };
  });
  if (none.length > 0) {
    out.push({
      id: NO_ALBUM_SECTION_ID,
      section: { id: NO_ALBUM_SECTION_ID, title: NO_ALBUM_LABEL, position: 0, album: null },
      items: none.sort(compareRuleCards),
    });
  }
  return out;
}

/**
 * Синтетичні розділи й картки у формі, яку вже вміє `buildTemplateView`. `position` — 1..n; порожніх розділів немає.
 */
export function buildDynamicSections(items: readonly RuleItem[]): { sections: TemplateSection[]; items: TemplateItem[] } {
  const sections: TemplateSection[] = [];
  const out: TemplateItem[] = [];
  bucketsOf(items).forEach((b, i) => {
    sections.push({ ...b.section, position: i + 1 });
    b.items.forEach((it, j) => {
      out.push({
        section_id: b.id,
        position: j + 1,
        card_id: it.card_id,
        caption: it.caption,
        image_path: it.image_path,
        group_id: it.group_id,
        group_name: it.group_name,
        group_kind: it.group_kind,
        member_id: it.member_id,
        member_name: it.member_name,
        member_ids: it.member_ids,
        member_names: it.member_names,
        album_id: it.album_id,
        album_title: it.album_title,
        status: it.status,
      });
    });
  });
  return { sections, items: out };
}

export type FreezeSection = { title: string; album_id: string | null; card_ids: string[] };

export type FreezeResult =
  | { ok: true; sections: FreezeSection[]; totalCards: number }
  | { ok: false; reason: "too_many_sections" | "too_many_cards" };

/** Назва розділу з суфіксом « (n)» так, щоб вийшло не більше `TEMPLATE_LIMITS.title` символів. */
export function partTitle(title: string, n: number): string {
  const suffix = ` (${n})`;
  const room = TEMPLATE_LIMITS.title - [...suffix].length;
  const base = normalizeName([...title].slice(0, Math.max(room, 1)).join(""));
  return `${base}${suffix}`;
}

/**
 * Знімок для «Заморозити»: розділи в порядку перегляду; розділ понад 100 карток ділиться на «Назва (1)», «Назва (2)».
 * Понад 50 розділів або 1000 карток — відмова.
 */
export function freezePayload(items: readonly RuleItem[]): FreezeResult {
  if (items.length > TEMPLATE_LIMITS.cardsTotal) return { ok: false, reason: "too_many_cards" };
  const sections: FreezeSection[] = [];
  for (const b of bucketsOf(items)) {
    const ids = b.items.map((i) => i.card_id);
    const title = normalizeName(b.section.title) || NO_ALBUM_LABEL;
    const albumId = b.section.album?.id ?? null;
    if (ids.length <= TEMPLATE_LIMITS.cardsPerSection) {
      sections.push({ title: [...title].slice(0, TEMPLATE_LIMITS.title).join(""), album_id: albumId, card_ids: ids });
      continue;
    }
    for (let at = 0, n = 1; at < ids.length; at += TEMPLATE_LIMITS.cardsPerSection, n++) {
      sections.push({
        title: partTitle(title, n),
        album_id: albumId,
        card_ids: ids.slice(at, at + TEMPLATE_LIMITS.cardsPerSection),
      });
    }
  }
  if (sections.length > TEMPLATE_LIMITS.sections) return { ok: false, reason: "too_many_sections" };
  return { ok: true, sections, totalCards: items.length };
}
