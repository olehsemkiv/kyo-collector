import { addToCollection } from "@/app/(app)/cards/collection-actions";
import type { CardFormState } from "@/app/(app)/cards/actions";
import { ALREADY_IN_COLLECTION_MESSAGE } from "@/lib/cards/errors";
import type { CollectionStatus } from "./status";

export const ADD_FAILED_MESSAGE = "Не вдалося додати. Спробуйте ще раз";

export type AddResult =
  | { ok: true }
  | { ok: false; message: string; alreadyInCollection: boolean };

const initialState: CardFormState = { status: "idle" };

/** Додає картку в мою колекцію (кількість 1). Ніколи не кидає: збій мережі стає повідомленням. */
export async function submitAddToCollection(cardId: string, status: CollectionStatus): Promise<AddResult> {
  const fd = new FormData();
  fd.set("cardId", cardId);
  fd.set("status", status);
  fd.set("quantity", "1");
  try {
    const res = await addToCollection(initialState, fd);
    if (res.status === "success") return { ok: true };
    const message =
      (res.status === "error" ? (res.message ?? Object.values(res.errors ?? {})[0]) : undefined) ??
      ADD_FAILED_MESSAGE;
    return { ok: false, message, alreadyInCollection: message === ALREADY_IN_COLLECTION_MESSAGE };
  } catch {
    return { ok: false, message: ADD_FAILED_MESSAGE, alreadyInCollection: false };
  }
}
