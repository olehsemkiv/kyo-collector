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

/** Значення таба на сторінці колекції: «owned» = «Мої» (в наявності + в дорозі). */
export type StatusFilter = "owned" | CollectionStatus;

export const OWNED_STATUSES: readonly CollectionStatus[] = ["have", "shipping"];

export function statusFilterValues(f: StatusFilter): CollectionStatus[] {
  return f === "owned" ? [...OWNED_STATUSES] : [f];
}

export const STATUS_TABS: { value: StatusFilter; label: string }[] = [
  { value: "owned", label: "Мої" }, // в наявності + в дорозі
  { value: "have", label: STATUS_LABELS.have },
  { value: "shipping", label: STATUS_LABELS.shipping },
  { value: "wishlist", label: STATUS_LABELS.wishlist },
];
