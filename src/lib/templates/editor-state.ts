import { normalizeName } from "@/lib/catalog/validation";
import { TEMPLATE_LIMITS } from "@/lib/templates/limits";
import type { TemplateDetail, TemplateItem } from "@/lib/types/template";

/** Чисті функції стану редактора темплейту (без React). Кожна повертає новий об'єкт. */

export type PickedCard = {
  id: string;
  caption: string;
  image_path: string;
  /** Учасниці за алфавітом (юніт — 2+); [] — уся група. */
  member_ids: string[];
  /** «Yeji, Yuna»; null — уся група. */
  member_names: string | null;
};

export type EditorSection = {
  /** Клієнтський ключ (id розділу змінюється при кожному збереженні). */
  key: string;
  title: string;
  albumId: string | null;
  cards: PickedCard[];
};

export type EditorState = {
  title: string;
  description: string;
  sections: EditorSection[];
};

export type Skipped = {
  /** Картка вже стоїть в іншому розділі цього темплейту. */
  elsewhere: number;
  /** Не додано через ліміт розділу (100) або темплейту (1000). */
  limit: number;
};

export type AlbumRef = {
  id: string;
  title: string;
  year: number | null;
  release_date: string | null;
};

export const EMPTY_SKIPPED: Skipped = { elsewhere: 0, limit: 0 };

export const emptyState = (): EditorState => ({ title: "", description: "", sections: [] });

export function totalCards(state: EditorState): number {
  let n = 0;
  for (const s of state.sections) n += s.cards.length;
  return n;
}

/** card_id -> розділ, у якому вона стоїть. */
export function placements(state: EditorState): Map<string, { key: string; title: string }> {
  const m = new Map<string, { key: string; title: string }>();
  for (const s of state.sections) {
    for (const c of s.cards) m.set(c.id, { key: s.key, title: s.title });
  }
  return m;
}

export const setTitle = (state: EditorState, title: string): EditorState => ({ ...state, title });
export const setDescription = (state: EditorState, description: string): EditorState => ({
  ...state,
  description,
});

/** Порожній розділ у кінці; за ліміту розділів нічого не робить. */
export function addSection(state: EditorState, key: string, title = ""): EditorState {
  if (state.sections.length >= TEMPLATE_LIMITS.sections) return state;
  return { ...state, sections: [...state.sections, { key, title, albumId: null, cards: [] }] };
}

function mapSection(
  state: EditorState,
  key: string,
  fn: (s: EditorSection) => EditorSection,
): EditorState {
  const cur = state.sections.find((s) => s.key === key);
  if (!cur) return state;
  const next = fn(cur);
  if (next === cur) return state;
  return { ...state, sections: state.sections.map((s) => (s.key === key ? next : s)) };
}

export const renameSection = (state: EditorState, key: string, title: string): EditorState =>
  mapSection(state, key, (s) => ({ ...s, title }));

export function removeSection(state: EditorState, key: string): EditorState {
  return { ...state, sections: state.sections.filter((s) => s.key !== key) };
}

function swap<T>(arr: T[], i: number, j: number): T[] {
  const next = arr.slice();
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** -1 вгору, 1 вниз; на межах нічого не змінює. */
export function moveSection(state: EditorState, key: string, dir: -1 | 1): EditorState {
  const i = state.sections.findIndex((s) => s.key === key);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= state.sections.length) return state;
  return { ...state, sections: swap(state.sections, i, j) };
}

/**
 * Переносить картку в розділ `toKey` на позицію `toIndex` (індекс у списку цільового розділу
 * ПІСЛЯ виймання картки; обмежується `0..len`). Той самий розділ — перестановка.
 * Невідомий розділ/картка або повний цільовий розділ (інший, ніж джерело) — без змін.
 */
export function moveCardTo(
  state: EditorState,
  cardId: string,
  toKey: string,
  toIndex: number,
): EditorState {
  const from = state.sections.find((s) => s.cards.some((c) => c.id === cardId));
  const to = state.sections.find((s) => s.key === toKey);
  if (!from || !to) return state;
  const card = from.cards.find((c) => c.id === cardId)!;
  const sameSection = from.key === to.key;
  if (!sameSection && to.cards.length >= TEMPLATE_LIMITS.cardsPerSection) return state;

  const target = (sameSection ? from.cards.filter((c) => c.id !== cardId) : to.cards).slice();
  // Infinity / NaN -> в кінець; -Infinity -> на початок.
  const raw = toIndex === -Infinity ? 0 : Number.isFinite(toIndex) ? Math.trunc(toIndex) : target.length;
  const at = Math.max(0, Math.min(raw, target.length));
  if (sameSection && from.cards[at]?.id === cardId) return state;
  target.splice(at, 0, card);

  return {
    ...state,
    sections: state.sections.map((s) => {
      if (s.key === to.key) return { ...s, cards: target };
      if (s.key === from.key) return { ...s, cards: s.cards.filter((c) => c.id !== cardId) };
      return s;
    }),
  };
}

export function removeCard(state: EditorState, key: string, cardId: string): EditorState {
  return mapSection(state, key, (s) => ({ ...s, cards: s.cards.filter((c) => c.id !== cardId) }));
}

/**
 * Додає картки в кінець розділу. Картки, що вже є в іншому розділі, пропускаються
 * (рахуються в `elsewhere`); картки, що вже є в цьому розділі, ігноруються мовчки.
 * Понад ліміт (100 у розділі / 1000 у темплейті) — обрізається й рахується в `limit`.
 */
export function addCards(
  state: EditorState,
  key: string,
  cards: PickedCard[],
): { state: EditorState; skipped: Skipped } {
  const target = state.sections.find((s) => s.key === key);
  if (!target) return { state, skipped: EMPTY_SKIPPED };
  const placed = placements(state);
  let total = totalCards(state);
  const added: PickedCard[] = [];
  const skipped: Skipped = { elsewhere: 0, limit: 0 };
  const seen = new Set<string>();
  for (const c of cards) {
    if (seen.has(c.id)) continue;
    seen.add(c.id);
    const at = placed.get(c.id);
    if (at) {
      if (at.key !== key) skipped.elsewhere++;
      continue;
    }
    if (
      target.cards.length + added.length >= TEMPLATE_LIMITS.cardsPerSection ||
      total >= TEMPLATE_LIMITS.cardsTotal
    ) {
      skipped.limit++;
      continue;
    }
    added.push(c);
    total++;
  }
  if (added.length === 0) return { state, skipped };
  return {
    state: mapSection(state, key, (s) => ({ ...s, cards: [...s.cards, ...added] })),
    skipped,
  };
}

/** Підпис учасниць (uk; «Уся група» без учасниць — в кінці) -> підпис (uk) -> id. */
export function compareCardsForTemplate(a: PickedCard, b: PickedCard): number {
  const am = a.member_names;
  const bm = b.member_names;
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

export function sortAlbumCards(cards: PickedCard[]): PickedCard[] {
  return cards.slice().sort(compareCardsForTemplate);
}

/** Від старіших до новіших: рік asc -> дата релізу asc (без дати — після датованих) -> назва (uk) -> id. Без року — в кінці. */
export function compareAlbumsOldestFirst(a: AlbumRef, b: AlbumRef): number {
  if (a.year !== b.year) {
    if (a.year === null) return 1;
    if (b.year === null) return -1;
    return a.year - b.year;
  }
  const ad = a.release_date ?? null;
  const bd = b.release_date ?? null;
  if (ad !== bd) {
    if (ad === null) return 1;
    if (bd === null) return -1;
    return ad < bd ? -1 : 1;
  }
  const byTitle = a.title.localeCompare(b.title, "uk");
  if (byTitle !== 0) return byTitle;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

const clip = (s: string) => [...s].slice(0, TEMPLATE_LIMITS.title).join("");

/** «Заповнити з альбому»: назва розділу береться з альбому лише якщо порожня; `albumId` записується. */
export function fillFromAlbum(
  state: EditorState,
  key: string,
  album: { id: string; title: string },
  cards: PickedCard[],
): { state: EditorState; skipped: Skipped } {
  const named = mapSection(state, key, (s) => ({
    ...s,
    title: s.title.trim() === "" ? clip(album.title) : s.title,
    albumId: album.id,
  }));
  const res = addCards(named, key, sortAlbumCards(cards));
  const before = state.sections.find((s) => s.key === key);
  const after = res.state.sections.find((s) => s.key === key);
  // Нічого не додано — назву й альбом розділу не чіпаємо.
  if (!before || !after || after.cards.length === before.cards.length) {
    return { state, skipped: res.skipped };
  }
  return res;
}

/**
 * «Розділ на кожен альбом гурту»: нові розділи в кінці від старіших альбомів до новіших.
 * Альбоми без карток (або де всі картки вже в темплейті) пропускаються; ліміт розділів 50.
 */
export function sectionsFromGroupAlbums(
  state: EditorState,
  albums: AlbumRef[],
  cardsByAlbum: ReadonlyMap<string, PickedCard[]>,
  makeKey: () => string,
): { state: EditorState; skipped: Skipped; created: number } {
  let current = state;
  const skipped: Skipped = { elsewhere: 0, limit: 0 };
  let created = 0;
  for (const album of albums.slice().sort(compareAlbumsOldestFirst)) {
    const cards = cardsByAlbum.get(album.id) ?? [];
    if (cards.length === 0) continue;
    if (current.sections.length >= TEMPLATE_LIMITS.sections) {
      skipped.limit += cards.length;
      continue;
    }
    const key = makeKey();
    const withSection = addSection(current, key);
    const filled = fillFromAlbum(withSection, key, album, cards);
    skipped.elsewhere += filled.skipped.elsewhere;
    skipped.limit += filled.skipped.limit;
    const section = filled.state.sections.find((s) => s.key === key);
    if (!section || section.cards.length === 0) continue; // нічого не додалось — розділ не створюємо
    current = filled.state;
    created++;
  }
  return { state: current, skipped, created };
}

export type TemplatePayload = {
  title: string;
  description: string;
  sections: { title: string; album_id: string | null; card_ids: string[] }[];
};

/** Порядок масивів = порядок у редакторі. Назви й опис нормалізовано (сервер перевіряє ще раз). */
export function toPayload(state: EditorState): TemplatePayload {
  return {
    title: normalizeName(state.title),
    description: state.description.replace(/\r\n?/g, "\n").trim(),
    sections: state.sections.map((s) => ({
      title: normalizeName(s.title),
      album_id: s.albumId,
      card_ids: s.cards.map((c) => c.id),
    })),
  };
}

export function isDirty(initial: EditorState, current: EditorState): boolean {
  return JSON.stringify(toPayload(initial)) !== JSON.stringify(toPayload(current));
}

/** Стан із збереженого темплейту: розділи й картки за `position`; картки, яких немає в `items`, відкидаються. */
export function initialFromDetail(
  detail: Pick<TemplateDetail, "title" | "description" | "sections">,
  items: TemplateItem[],
  makeKey: () => string,
): EditorState {
  const bySection = new Map<string, TemplateItem[]>();
  for (const it of items) {
    const list = bySection.get(it.section_id);
    if (list) list.push(it);
    else bySection.set(it.section_id, [it]);
  }
  const sections = detail.sections
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((s) => ({
      key: makeKey(),
      title: s.title,
      albumId: s.album?.id ?? null,
      cards: (bySection.get(s.id) ?? [])
        .slice()
        .sort((a, b) => a.position - b.position)
        .map((it) => ({
          id: it.card_id,
          caption: it.caption,
          image_path: it.image_path,
          member_ids: it.member_ids ?? [],
          member_names: it.member_names,
        })),
    }));
  return { title: detail.title, description: detail.description ?? "", sections };
}
