// Чиста логіка SelectMenu (без React і DOM) — покривається Vitest.

export type SelectOption = {
  value: string;
  label: string;
  /** Додатковий текст (рік альбому): шукається й показується справа. */
  description?: string;
  thumb?: { path: string | null; shape: "square" | "round" };
  /** Значок замість мініатюри (напр. «Інше» — картки без альбому). Має пріоритет над `thumb`. */
  icon?: "other";
  /** `id` секції (гурту), якщо список розбито на секції. */
  section?: string;
};

export type SelectSection = { id: string; label: string };

export const PAGE_STEP = 10;

/** ArrowUp/Down, Home/End, PageUp/PageDown. Без зациклення; -1 = нічого не активне. */
export function moveActive(key: string, activeIndex: number, count: number): number {
  if (count <= 0) return -1;
  const last = count - 1;
  const clamp = (n: number) => Math.min(last, Math.max(0, n));
  switch (key) {
    case "ArrowDown":
      return activeIndex < 0 ? 0 : clamp(activeIndex + 1);
    case "ArrowUp":
      return activeIndex < 0 ? last : clamp(activeIndex - 1);
    case "Home":
      return 0;
    case "End":
      return last;
    case "PageDown":
      return activeIndex < 0 ? 0 : clamp(activeIndex + PAGE_STEP);
    case "PageUp":
      return activeIndex < 0 ? last : clamp(activeIndex - PAGE_STEP);
    default:
      return activeIndex;
  }
}

const lower = (s: string) => s.toLocaleLowerCase("uk");

/**
 * Пошук за префіксом буфера (без урахування регістру), циклічно. Один символ або той самий символ,
 * що повторюється, шукає наступну опцію з цією літерою після `fromIndex`; довший буфер починає з `fromIndex`.
 * Повертає індекс або -1.
 */
export function typeahead(buffer: string, labels: string[], fromIndex: number): number {
  const b = lower(buffer);
  const n = labels.length;
  if (b === "" || n === 0) return -1;
  const chars = Array.from(b);
  const repeated = chars.length > 1 && chars.every((c) => c === chars[0]);
  const prefix = repeated || chars.length === 1 ? chars[0] : b;
  const start = repeated || chars.length === 1 ? fromIndex + 1 : Math.max(fromIndex, 0);
  for (let i = 0; i < n; i++) {
    const idx = (((start + i) % n) + n) % n;
    if (lower(labels[idx]).startsWith(prefix)) return idx;
  }
  return -1;
}

/** Пробіл — частина typeahead-буфера, якщо набір триває; інакше він перемикає опцію. */
export function spaceExtendsBuffer(buffer: string): boolean {
  return buffer !== "";
}

/** Мульти: Backspace/Delete при порожньому пошуку (або Ctrl/Cmd+Backspace/Delete) скидає вибір. */
export function isResetAllKey(
  key: string,
  { ctrl, query }: { ctrl: boolean; query: string },
): boolean {
  if (key !== "Backspace" && key !== "Delete") return false;
  return ctrl || query === "";
}

/** Мінімальний інтервал між закриттям і кліком по тригеру, після якого клік знову відкриває. */
export const REOPEN_GUARD_MS = 150;

/** Клік по тригеру одразу після закриття (світле закриття тим самим кліком) не відкриває список знову. */
export function shouldIgnoreTriggerClick(closedAt: number | null, now: number): boolean {
  return closedAt !== null && now - closedAt < REOPEN_GUARD_MS;
}

/** Підрядок без урахування регістру в назві й `description`. */
export function filterOptions<T extends { label: string; description?: string }>(
  options: T[],
  query: string,
): T[] {
  const q = lower(query.trim());
  if (q === "") return options;
  return options.filter((o) => lower(o.label).includes(q) || lower(o.description ?? "").includes(q));
}

export function toggleValue(values: string[], v: string): string[] {
  return values.includes(v) ? values.filter((x) => x !== v) : [...values, v];
}

/** Рівність як множин (порядок не важить). */
export function sameSelection(a: string[], b: string[]): boolean {
  const sa = new Set(a);
  const sb = new Set(b);
  if (sa.size !== sb.size) return false;
  for (const x of sa) if (!sb.has(x)) return false;
  return true;
}

/** 0 -> placeholder; 1-2 -> «A, B»; 3+ -> «A +2». */
export function summaryText(
  labels: string[],
  { placeholder, max = 2 }: { placeholder: string; max?: number },
): string {
  if (labels.length === 0) return placeholder;
  if (labels.length <= max) return labels.join(", ");
  return `${labels[0]} +${labels.length - 1}`;
}

export type ListEntry = { option: SelectOption; index: number };
export type ListItem =
  | { type: "option"; entry: ListEntry }
  | { type: "section"; id: string; label: string; entries: ListEntry[] };

/**
 * Опції для рендеру: плоский список (індекси для клавіатури/aria-activedescendant) і, за наявності
 * секцій, групи. Порожні секції пропускаються; опції без відомої секції йдуть в кінці без заголовка.
 */
export function groupOptions(
  options: SelectOption[],
  sections?: SelectSection[],
): { flat: SelectOption[]; items: ListItem[] } {
  if (!sections || sections.length === 0) {
    const entries = options.map((option, index) => ({ option, index }));
    return { flat: options, items: entries.map((entry) => ({ type: "option" as const, entry })) };
  }
  const flat: SelectOption[] = [];
  const items: ListItem[] = [];
  const known = new Set(sections.map((s) => s.id));
  for (const s of sections) {
    const entries: ListEntry[] = [];
    for (const option of options) {
      if (option.section !== s.id) continue;
      entries.push({ option, index: flat.length });
      flat.push(option);
    }
    if (entries.length > 0) items.push({ type: "section", id: s.id, label: s.label, entries });
  }
  for (const option of options) {
    if (option.section !== undefined && known.has(option.section)) continue;
    items.push({ type: "option", entry: { option, index: flat.length } });
    flat.push(option);
  }
  return { flat, items };
}
