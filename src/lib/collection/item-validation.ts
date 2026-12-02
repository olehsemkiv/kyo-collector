import { isCollectionStatus, type CollectionStatus } from "./status";

export type CollectionItemRaw = { status: string; quantity: string; note: string };

export type CollectionItemInput = {
  status: CollectionStatus;
  quantity: number;
  note: string | null;
};

export type CollectionItemField = "status" | "quantity" | "note";

export type CollectionItemValidation =
  | { ok: true; data: CollectionItemInput }
  | { ok: false; errors: Partial<Record<CollectionItemField, string>> };

/** Wishlist: кількість завжди 1 (поле ігнорується). */
export function validateCollectionItemInput(raw: CollectionItemRaw): CollectionItemValidation {
  const errors: Partial<Record<CollectionItemField, string>> = {};

  const status = raw.status;
  if (!isCollectionStatus(status)) errors.status = "Оберіть статус";

  let quantity = 1;
  if (status !== "wishlist") {
    const q = raw.quantity.trim();
    if (/^\d{1,2}$/.test(q) && Number(q) >= 1 && Number(q) <= 99) {
      quantity = Number(q);
    } else {
      quantity = 0;
      errors.quantity = "Кількість: ціле число від 1 до 99";
    }
  }

  const noteTrim = raw.note.replace(/\r\n?/g, "\n").trim();
  let note: string | null = null;
  if (noteTrim !== "") {
    if ([...noteTrim].length > 500) errors.note = "Нотатка: не більше 500 символів";
    else note = noteTrim;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, data: { status: status as CollectionStatus, quantity, note } };
}

/** Сирі значення запису колекції з FormData; `statusKey` — ім'я поля статусу. */
export function itemRawFromFormData(fd: FormData, statusKey = "status"): CollectionItemRaw {
  const s = (key: string) => String(fd.get(key) ?? "").replace(/\r\n?/g, "\n");
  return { status: s(statusKey), quantity: s("quantity"), note: s("note") };
}
