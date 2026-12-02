export type NavSection = "collection" | "groups" | "catalog" | "add";

const COLLECTION_RE = /^\/(?:cards|u\/[^/]+\/collection)(?:\/|$)/;
const GROUPS_RE = /^\/(?:groups|u\/[^/]+\/groups)(?:\/|$)/;
const CATALOG_RE = /^\/catalog(?:\/|$)/;
const ADD_RE = /^\/add(?:\/|$)/;

/**
 * Розділ головного меню за шляхом. Пункт означає розділ, а не чию колекцію ми дивимось:
 * `/u/<x>/collection` підсвічує «Колекцію», `/u/<x>/groups…` — «Мої гурти», профіль `/u/<x>` — нічого.
 */
export function navSection(pathname: string): NavSection | null {
  if (COLLECTION_RE.test(pathname)) return "collection";
  if (GROUPS_RE.test(pathname)) return "groups";
  if (CATALOG_RE.test(pathname)) return "catalog";
  if (ADD_RE.test(pathname)) return "add";
  return null;
}
