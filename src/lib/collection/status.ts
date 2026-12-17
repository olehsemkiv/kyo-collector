export const COLLECTION_STATUSES = ["have", "shipping", "wishlist"] as const;
export type CollectionStatus = (typeof COLLECTION_STATUSES)[number];

export const STATUS_LABELS: Record<CollectionStatus, string> = {
  have: "В наявності",
  shipping: "В дорозі",
  wishlist: "Wishlist",
};

export function isCollectionStatus(v: unknown): v is CollectionStatus {
  return typeof v === "string" && (COLLECTION_STATUSES as readonly string[]).includes(v);
}

/**
 * Статуси, які рахують діаграми, лічильники профілю/друзів, «Останні додані» і статистика групи
 * (рішення користувача: лише «В наявності»). Має збігатися з `ci.status = 'have'` у view (міграція C1).
 */
export const COUNTED_STATUSES: readonly CollectionStatus[] = ["have"];

/**
 * Значення таба на сторінці колекції: «owned» = «Мої» = лише «В наявності» (фідбек №7: «в дорозі» не мої,
 * доки не змінено статус). Окремого таба «В наявності» немає; `?status=have` зі старих посилань → «owned».
 */
export type StatusFilter = "owned" | "shipping" | "wishlist";

/** Що показує біндер гурту й «Мої гурти»: на руках + в дорозі (з позначкою; лічильники — окремо). */
export const OWNED_STATUSES: readonly CollectionStatus[] = ["have", "shipping"];

export function statusFilterValues(f: StatusFilter): CollectionStatus[] {
  return f === "owned" ? ["have"] : [f];
}

export const STATUS_TABS: { value: StatusFilter; label: string }[] = [
  { value: "owned", label: "Мої" }, // лише в наявності
  { value: "shipping", label: STATUS_LABELS.shipping },
  { value: "wishlist", label: STATUS_LABELS.wishlist },
];
