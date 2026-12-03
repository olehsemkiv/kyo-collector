"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/catalog/validation";
import { cardErrorMessage, NOT_FOUND_OR_FORBIDDEN, type CardOp } from "@/lib/cards/errors";
import { itemRawFromFormData, validateCollectionItemInput } from "@/lib/collection/item-validation";
import type { CardFormState } from "./actions";

const BAD_ID: CardFormState = { status: "error", message: "Некоректний запис" };

function str(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "");
}

function dbError(op: CardOp, err: { code?: string; message?: string; details?: string }): CardFormState {
  return { status: "error", message: cardErrorMessage(op, err).message };
}

// Лічильники друзів живуть у (app)/layout.tsx, тож скидаємо все (як у cards/actions.ts).
function revalidateAll() {
  revalidatePath("/", "layout");
}

/** «Додати в колекцію»: новий запис (user_id = auth.uid() за default). Дубль -> 23505 collection_items_pkey. */
export async function addToCollection(
  _prev: CardFormState,
  formData: FormData,
): Promise<CardFormState> {
  await requireUser();
  const cardId = str(formData, "cardId");
  if (!isUuid(cardId)) return BAD_ID;
  const v = validateCollectionItemInput(itemRawFromFormData(formData));
  if (!v.ok) return { status: "error", errors: v.errors };

  const supabase = await createClient();
  const { error } = await supabase.from("collection_items").insert({
    card_id: cardId,
    status: v.data.status,
    quantity: v.data.quantity,
    note: v.data.note,
  });
  if (error) return dbError("add", error);

  revalidateAll();
  return { status: "success", message: "Додано в колекцію" };
}

/** Зміна мого запису: статус, кількість, нотатка. */
export async function updateCollectionItem(
  _prev: CardFormState,
  formData: FormData,
): Promise<CardFormState> {
  const user = await requireUser();
  const cardId = str(formData, "cardId");
  if (!isUuid(cardId)) return BAD_ID;
  const v = validateCollectionItemInput(itemRawFromFormData(formData));
  if (!v.ok) return { status: "error", errors: v.errors };

  const supabase = await createClient();
  const res = await supabase
    .from("collection_items")
    .update({ status: v.data.status, quantity: v.data.quantity, note: v.data.note })
    .eq("user_id", user.id)
    .eq("card_id", cardId)
    .select("card_id");
  if (res.error) return dbError("item", res.error);
  if (!res.data || res.data.length === 0) return { status: "error", message: NOT_FOUND_OR_FORBIDDEN };

  revalidateAll();
  return { status: "success", message: "Збережено" };
}

/** «Прибрати з колекції»: видаляє лише мій запис; картка лишається в каталозі. */
export async function removeFromCollection(
  _prev: CardFormState,
  formData: FormData,
): Promise<CardFormState> {
  const user = await requireUser();
  const cardId = str(formData, "cardId");
  if (!isUuid(cardId)) return BAD_ID;

  const supabase = await createClient();
  const res = await supabase
    .from("collection_items")
    .delete()
    .eq("user_id", user.id)
    .eq("card_id", cardId)
    .select("card_id");
  if (res.error) return dbError("item", res.error);
  if (!res.data || res.data.length === 0) return { status: "error", message: NOT_FOUND_OR_FORBIDDEN };

  revalidateAll();
  return { status: "success", message: "Прибрано з колекції" };
}

export type SetFeaturedResult =
  | { ok: true; featured: boolean }
  | { ok: false; message: string };

/** Зірочка: додати/прибрати картку з вітрини (лише «В наявності», до 12 — перевіряє тригер БД). */
export async function setCardFeatured(
  cardId: string,
  featured: boolean,
): Promise<SetFeaturedResult> {
  const user = await requireUser();
  if (!isUuid(cardId)) return { ok: false, message: BAD_ID.message ?? "Некоректний запис" };

  const supabase = await createClient();
  const res = await supabase
    .from("collection_items")
    .update({ featured_at: featured ? new Date().toISOString() : null })
    .eq("user_id", user.id)
    .eq("card_id", cardId)
    .select("card_id, featured_at");
  if (res.error) return { ok: false, message: cardErrorMessage("feature", res.error).message };
  if (!res.data || res.data.length === 0) return { ok: false, message: NOT_FOUND_OR_FORBIDDEN };

  revalidateAll();
  return { ok: true, featured: res.data[0].featured_at != null };
}
