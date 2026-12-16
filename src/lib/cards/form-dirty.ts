// Чи містить форма картки незбережені зміни (для гарда виходу). Чисті функції.

export type CardFormValues = {
  caption: string;
  groupId: string;
  memberId: string;
  isUnit: boolean;
  unitIds: readonly string[];
  albumId: string;
  tagIds: Iterable<string>;
  hasPhoto: boolean;
  /** Лише create. */
  addStatus?: string;
  quantity?: string;
  note?: string;
};

export type CardFormSnapshot = {
  caption: string;
  groupId: string;
  memberId: string;
  isUnit: boolean;
  unitIds: string[];
  albumId: string;
  tagIds: string[];
  hasPhoto: boolean;
  addStatus: string;
  quantity: string;
  note: string;
};

/** Значення «за замовчуванням» для створення (статус «В наявності», кількість 1). */
export const CREATE_DEFAULTS = { addStatus: "have", quantity: "1", note: "" } as const;

const sorted = (xs: Iterable<string>) => [...xs].sort();

export function cardFormSnapshot(v: CardFormValues): CardFormSnapshot {
  return {
    caption: v.caption.trim(),
    groupId: v.groupId,
    memberId: v.memberId,
    isUnit: v.isUnit,
    unitIds: sorted(v.unitIds),
    albumId: v.albumId,
    tagIds: sorted(v.tagIds),
    hasPhoto: v.hasPhoto,
    addStatus: v.addStatus ?? CREATE_DEFAULTS.addStatus,
    quantity: v.quantity ?? CREATE_DEFAULTS.quantity,
    note: (v.note ?? CREATE_DEFAULTS.note).trim(),
  };
}

export function isCardFormDirty(initial: CardFormSnapshot, current: CardFormSnapshot): boolean {
  return JSON.stringify(initial) !== JSON.stringify(current);
}
