export type NavSection = "home" | "collection" | "groups" | "templates" | "catalog" | "add";

const HOME_RE = /^\/$/;
const COLLECTION_RE = /^\/(?:cards|u\/[^/]+\/collection)(?:\/|$)/;
const GROUPS_RE = /^\/(?:groups|u\/[^/]+\/groups)(?:\/|$)/;
const TEMPLATES_RE = /^\/(?:templates|u\/[^/]+\/templates)(?:\/|$)/;
const CATALOG_RE = /^\/catalog(?:\/|$)/;
const ADD_RE = /^\/add(?:\/|$)/;
const SETTINGS_RE = /^\/settings(?:\/|$)/;

/**
 * Розділ головного меню за шляхом. Пункт означає розділ, а не чию колекцію ми дивимось:
 * `/` — «Головна», `/u/<x>/collection` підсвічує «Колекцію», `/u/<x>/groups…` — «Мої гурти»,
 * профіль друга `/u/<x>` — жодного розділу (підсвічується лише пункт «Друзі»; на `/u/<x>/collection|groups|templates`
 * світяться і розділ, і «Друзі»).
 */
export function navSection(pathname: string): NavSection | null {
  if (HOME_RE.test(pathname)) return "home";
  if (COLLECTION_RE.test(pathname)) return "collection";
  if (GROUPS_RE.test(pathname)) return "groups";
  if (TEMPLATES_RE.test(pathname)) return "templates";
  if (CATALOG_RE.test(pathname)) return "catalog";
  if (ADD_RE.test(pathname)) return "add";
  return null;
}

export function isSettingsPath(pathname: string): boolean {
  return SETTINGS_RE.test(pathname);
}

/** Пункти меню в порядку показу. `shortLabel` — для вузької нижньої панелі. */
export const NAV_ITEMS: readonly { section: NavSection; href: string; label: string; shortLabel: string }[] = [
  { section: "home", href: "/", label: "Головна", shortLabel: "Головна" },
  { section: "collection", href: "/cards", label: "Колекція", shortLabel: "Колекція" },
  { section: "groups", href: "/groups", label: "Мої гурти", shortLabel: "Гурти" },
  { section: "templates", href: "/templates", label: "Темплейти", shortLabel: "Темплейти" },
  { section: "catalog", href: "/catalog", label: "Каталог", shortLabel: "Каталог" },
  { section: "add", href: "/add", label: "Додати", shortLabel: "Додати" },
];
