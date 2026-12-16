/** Заголовки вкладок. Без імпорту next/font, щоб модуль можна було тестувати. */

export const BRAND_TITLE = "KYO - Karton";

export const ROOT_TITLE = {
  default: BRAND_TITLE,
  template: "%s · KYO",
} as const;

/** Статичні заголовки сторінок (без суфікса: його додає `ROOT_TITLE.template`). */
export const PAGE_TITLES = {
  login: "Вхід",
  cards: "Моя колекція",
  groups: "Мої гурти",
  templates: "Мої темплейти",
  newTemplate: "Новий темплейт",
  catalog: "Каталог",
  catalogTemplates: "Каталог темплейтів",
  add: "Додати картку",
  addCatalog: "Гурти й альбоми",
  addTags: "Теги",
  settings: "Налаштування",
  notFound: "Не знайдено",
} as const;

/** Абсолютний заголовок головної: шаблон до нього не застосовується. */
export const HOME_TITLE = { absolute: BRAND_TITLE } as const;

const MAX_TITLE = 60;

export function truncateTitle(text: string, max: number = MAX_TITLE): string {
  const t = text.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1).trimEnd()}…`;
}

function clean(name: string | null | undefined): string {
  return truncateTitle(name ?? "");
}

/** `«{підпис}»`, запасний — «Картка». */
export function cardTitle(caption: string | null | undefined): string {
  return clean(caption) || "Картка";
}

export function groupTitle(name: string | null | undefined, stats = false): string {
  const n = clean(name);
  if (stats) return n ? `Статистика ${n}` : "Статистика";
  return n || "Гурт";
}

export function templateTitle(title: string | null | undefined, edit = false): string {
  const n = clean(title);
  if (edit) return n ? `Редагування: ${n}` : "Редагування темплейту";
  return n || "Темплейт";
}

export type FriendTitleKind = "profile" | "collection" | "groups" | "templates";

const FRIEND_PREFIX: Record<FriendTitleKind, { prefix: string; fallback: string }> = {
  profile: { prefix: "", fallback: "Профіль" },
  collection: { prefix: "Колекція ", fallback: "Колекція" },
  groups: { prefix: "Гурти ", fallback: "Гурти" },
  templates: { prefix: "Темплейти ", fallback: "Темплейти" },
};

/** Заголовок сторінки друга: `{prefix}{ім'я}`; порожнє ім'я → запасний. */
export function friendTitle(kind: FriendTitleKind, name: string | null | undefined): string {
  const n = clean(name);
  const { prefix, fallback } = FRIEND_PREFIX[kind];
  return n ? `${prefix}${n}` : fallback;
}

/** `{назва} · {ім'я}` для вкладених сторінок друга (гурт, темплейт). */
export function friendItemTitle(
  item: string | null | undefined,
  friend: string | null | undefined,
  fallback: string,
  stats = false,
): string {
  const i = clean(item);
  if (!i) return stats ? "Статистика" : fallback;
  const base = stats ? `Статистика ${i}` : i;
  const f = clean(friend);
  return f ? `${base} · ${f}` : base;
}
