import { NO_ALBUM_LABEL } from "@/lib/catalog/display";
import { CHART_COLORS, COLOR_NONE, COLOR_OTHER } from "./palette";

export type AlbumStatRow = {
  group_id: string;
  group_name: string;
  album_id: string | null;
  album_title: string | null;
  album_year: number | null;
  album_release_date?: string | null;
  cards: number;
  copies: number;
};

export type MemberStatRow = {
  group_id: string;
  member_id: string | null;
  member_name: string | null;
  cards: number;
  copies: number;
};

export type StatItem = {
  key: string;
  label: string;
  sublabel?: string;
  cards: number;
  copies: number;
  kind: "item" | "none" | "other";
  year?: number | null;
  releaseDate?: string | null;
  /** Шлях зображення в bucket `catalog` (мініатюра в таблиці); додає `withImages`. */
  imagePath?: string | null;
};

export type Slice = StatItem & {
  percent: number;
  percentLabel: string;
  color: string;
};

export type PluralForms = readonly [one: string, few: string, many: string];

export const CARD_FORMS: PluralForms = ["картка", "картки", "карток"];
/** Родовий відмінок: «розподіл 1 картки / 3 карток / 5 карток». */
export const CARD_FORMS_GEN: PluralForms = ["картки", "карток", "карток"];
export const COPY_FORMS: PluralForms = ["копія", "копії", "копій"];
export const ALBUM_FORMS: PluralForms = ["альбом", "альбоми", "альбомів"];
export const MEMBER_FORMS: PluralForms = ["учасниця", "учасниці", "учасниць"];
export const GROUP_FORMS: PluralForms = ["група", "групи", "груп"];

/** Називний відмінок: 1 картка, 2 картки, 5 карток, 21 картка. */
export function plural(n: number, forms: PluralForms): string {
  const abs = Math.abs(n);
  const m10 = abs % 10;
  const m100 = abs % 100;
  if (m10 === 1 && m100 !== 11) return forms[0];
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return forms[1];
  return forms[2];
}

/** Метод найбільших залишків: цілі відсотки з сумою рівно 100 (або всі 0 при total = 0). */
export function largestRemainderPercents(values: number[]): number[] {
  const safe = values.map((v) => (Number.isFinite(v) && v > 0 ? v : 0));
  const total = safe.reduce((a, b) => a + b, 0);
  if (total === 0) return safe.map(() => 0);

  const floors = safe.map((v) => Math.floor((v * 100) / total));
  // Залишок у цілих (залишок ділення v*100 на total), без похибок float для цілих значень.
  const rems = safe.map((v) => (v * 100) % total);
  let left = 100 - floors.reduce((a, b) => a + b, 0);
  const order = safe
    .map((v, i) => i)
    .sort((a, b) => rems[b] - rems[a] || safe[b] - safe[a] || a - b);
  for (const i of order) {
    if (left <= 0) break;
    floors[i] += 1;
    left -= 1;
  }
  return floors;
}

/**
 * Відсотки «від бази»: кожне значення незалежно, round(v * 100 / base), не більше 100.
 * Сума може перевищувати 100 (юніт-картка рахується кожній учасниці). base <= 0 -> нулі.
 */
export function percentsOfBase(values: number[], base: number): number[] {
  return values.map((v) =>
    base > 0 && Number.isFinite(v) && v > 0 ? Math.min(100, Math.round((v * 100) / base)) : 0,
  );
}

export function percentLabel(value: number, percent: number): string {
  return value > 0 && percent === 0 ? "<1%" : `${percent}%`;
}

function compareItems(a: StatItem, b: StatItem): number {
  if (b.cards !== a.cards) return b.cards - a.cards;
  const ay = a.year ?? null;
  const by = b.year ?? null;
  if (ay !== by) {
    if (ay === null) return 1;
    if (by === null) return -1;
    return by - ay;
  }
  const ad = a.releaseDate ?? null;
  const bd = b.releaseDate ?? null;
  if (ad !== bd) {
    if (ad === null) return 1;
    if (bd === null) return -1;
    return ad < bd ? 1 : -1;
  }
  const byLabel = a.label.localeCompare(b.label, "uk");
  if (byLabel !== 0) return byLabel;
  return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
}

const KIND_RANK = { item: 0, other: 1, none: 2 } as const;

/** cards desc, рік desc (null в кінці), назва, key; «Решта альбомів», потім «Інше» завжди в кінці. */
export function sortStatItems(items: StatItem[]): StatItem[] {
  return [...items].sort(
    (a, b) => KIND_RANK[a.kind] - KIND_RANK[b.kind] || compareItems(a, b),
  );
}

export function bucketSlices(
  items: StatItem[],
  opts: { max?: number; otherLabel?: (count: number) => string } = {},
): StatItem[] {
  const max = opts.max ?? 8;
  const otherLabel =
    opts.otherLabel ?? ((k: number) => `Решта альбомів (${k})`);

  const none = items.find((i) => i.kind === "none" && i.cards > 0) ?? null;
  const regular = sortStatItems(items.filter((i) => i.kind === "item" && i.cards > 0));
  const special = none ? 1 : 0;

  if (regular.length + special <= max) {
    return none ? [...regular, none] : regular;
  }
  const keep = max - 1 - special;
  const rest = regular.slice(keep);
  const other: StatItem = {
    key: "other",
    label: otherLabel(rest.length),
    cards: rest.reduce((s, i) => s + i.cards, 0),
    copies: rest.reduce((s, i) => s + i.copies, 0),
    kind: "other",
  };
  return [...regular.slice(0, keep), other, ...(none ? [none] : [])];
}

export function toSlices(
  items: StatItem[],
  palette: readonly string[] = CHART_COLORS,
  /** Якщо задано — відсотки від цієї бази (сума може бути > 100), інакше частка від суми. */
  percentBase?: number,
  /** Кольори шматків за ключем (з обкладинок альбомів, `assignSliceColors`); решта — з палітри. */
  colorOverrides?: ReadonlyMap<string, string>,
): Slice[] {
  const percents =
    percentBase === undefined
      ? largestRemainderPercents(items.map((i) => i.cards))
      : percentsOfBase(items.map((i) => i.cards), percentBase);
  let rank = 0;
  return items.map((item, idx) => {
    let color: string;
    if (item.kind === "none") color = COLOR_NONE;
    else if (item.kind === "other") color = COLOR_OTHER;
    else {
      const fallback = palette[rank++ % palette.length];
      color = colorOverrides?.get(item.key) ?? fallback;
    }
    return {
      ...item,
      percent: percents[idx],
      percentLabel: percentLabel(item.cards, percents[idx]),
      color,
    };
  });
}

export { NO_ALBUM_LABEL };
export const NO_MEMBER_LABEL = "Уся група";

/** Рядки view -> елементи діаграми. «Інше» (без альбому) з усіх груп зводиться в один елемент. */
export function albumItems(rows: AlbumStatRow[], groupId: string | null): StatItem[] {
  const items: StatItem[] = [];
  let noneCards = 0;
  let noneCopies = 0;
  let hasNone = false;
  for (const r of rows) {
    if (groupId && r.group_id !== groupId) continue;
    if (r.album_id === null) {
      noneCards += r.cards;
      noneCopies += r.copies;
      hasNone = true;
      continue;
    }
    const title = r.album_title ?? "—";
    items.push({
      key: r.album_id,
      label: r.album_year != null ? `${title} · ${r.album_year}` : title,
      sublabel: groupId ? undefined : r.group_name,
      cards: r.cards,
      copies: r.copies,
      kind: "item",
      year: r.album_year,
      releaseDate: r.album_release_date ?? null,
    });
  }
  if (hasNone) {
    items.push({ key: "none", label: NO_ALBUM_LABEL, cards: noneCards, copies: noneCopies, kind: "none" });
  }
  return items;
}

export function memberItems(rows: MemberStatRow[]): StatItem[] {
  const items: StatItem[] = [];
  let noneCards = 0;
  let noneCopies = 0;
  let hasNone = false;
  for (const r of rows) {
    if (r.member_id === null) {
      noneCards += r.cards;
      noneCopies += r.copies;
      hasNone = true;
      continue;
    }
    items.push({
      key: r.member_id,
      label: r.member_name ?? "—",
      cards: r.cards,
      copies: r.copies,
      kind: "item",
    });
  }
  if (hasNone) {
    items.push({ key: "none", label: NO_MEMBER_LABEL, cards: noneCards, copies: noneCopies, kind: "none" });
  }
  return items;
}

/** «Усі групи»: один елемент діаграми на групу. */
export function groupItems(groups: GroupTotal[]): StatItem[] {
  return groups.map((g) => ({
    key: g.id,
    label: g.name,
    cards: g.cards,
    copies: g.copies,
    kind: "item" as const,
  }));
}

export type GroupTotal = { id: string; name: string; cards: number; copies: number };

export function groupTotals(
  rows: { group_id: string; group_name: string; cards: number; copies: number }[],
): GroupTotal[] {
  const map = new Map<string, GroupTotal>();
  for (const r of rows) {
    const g = map.get(r.group_id) ?? { id: r.group_id, name: r.group_name, cards: 0, copies: 0 };
    g.cards += r.cards;
    g.copies += r.copies;
    map.set(r.group_id, g);
  }
  return [...map.values()].sort(
    (a, b) => b.cards - a.cards || a.name.localeCompare(b.name, "uk"),
  );
}

export function totals(rows: { cards: number; copies: number }[]): {
  cards: number;
  copies: number;
} {
  return {
    cards: rows.reduce((s, r) => s + r.cards, 0),
    copies: rows.reduce((s, r) => s + r.copies, 0),
  };
}

/** «71 картка» або «71 картка · 73 копії», коли копій більше. */
export function countsLabel(t: { cards: number; copies: number }): string {
  const base = `${t.cards} ${plural(t.cards, CARD_FORMS)}`;
  return t.copies !== t.cards ? `${base} · ${t.copies} ${plural(t.copies, COPY_FORMS)}` : base;
}
