"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/catalog/validation";
import { CARD_BUCKET } from "@/lib/cards/storage";
import {
  cardErrorMessage,
  NOT_FOUND_OR_FORBIDDEN,
  type CardOp,
} from "@/lib/cards/errors";
import {
  cardRawFromFormData,
  newCardRawFromFormData,
  validateCardInput,
  validateNewCardInput,
  type CardInput,
} from "@/lib/cards/validation";

export type CardFormState = {
  status: "idle" | "success" | "error";
  message?: string;
  errors?: Partial<Record<string, string>>;
};

const BAD_ID: CardFormState = { status: "error", message: "Некоректний запис" };
const PHOTO_MISSING: CardFormState = {
  status: "error",
  errors: { image: "Фото не завантажилось, спробуйте ще раз" },
};

function str(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "");
}

function dbError(op: CardOp, err: { code?: string; message?: string; details?: string }) {
  const { field, message } = cardErrorMessage(op, err);
  return (field
    ? { status: "error", errors: { [field]: message } }
    : { status: "error", message }) as CardFormState;
}

function cardParams(d: CardInput) {
  return {
    p_group_id: d.groupId,
    p_member_id: d.memberId,
    p_album_id: d.albumId,
    p_caption: d.caption,
    p_image_path: d.imagePath,
    p_tag_ids: d.tagIds,
    // Завжди передаємо (навіть []), інакше PostgREST обере стару сигнатуру RPC без p_member_ids.
    p_member_ids: d.memberIds,
  };
}

// revalidatePath("/", "layout") скидає Client Cache усіх маршрутів: бокова панель
// друзів (лічильники карток) живе в (app)/layout.tsx, який при клієнтській навігації
// сам не перерендерюється, тож вузькі revalidatePath її не оновлять.
function revalidateAll() {
  revalidatePath("/", "layout");
}

export async function createCard(
  _prev: CardFormState,
  formData: FormData,
): Promise<CardFormState> {
  const user = await requireUser();
  const v = validateNewCardInput(newCardRawFromFormData(formData), user.id);
  if (!v.ok) return { status: "error", errors: v.errors };

  const supabase = await createClient();
  const exists = await supabase.storage.from(CARD_BUCKET).exists(v.data.imagePath);
  if (exists.error || !exists.data) return PHOTO_MISSING;

  // Картка каталогу, теги і (за потреби) мій запис колекції — однією транзакцією (RPC);
  // автора (cards.owner_id) і user_id запису виставляє default auth.uid().
  const res = await supabase.rpc("create_catalog_card", {
    ...cardParams(v.data),
    p_status: v.data.item?.status ?? null,
    p_quantity: v.data.item?.quantity ?? null,
    p_note: v.data.item?.note ?? null,
  });
  if (res.error || typeof res.data !== "string") return dbError("create", res.error ?? {});
  const id = res.data;

  revalidateAll();
  redirect(`/cards/${id}`);
}

export async function updateCard(
  _prev: CardFormState,
  formData: FormData,
): Promise<CardFormState> {
  const user = await requireUser();
  const id = str(formData, "id");
  if (!isUuid(id)) return BAD_ID;
  const v = validateCardInput(cardRawFromFormData(formData), user.id);
  if (!v.ok) return { status: "error", errors: v.errors };

  const supabase = await createClient();
  const exists = await supabase.storage.from(CARD_BUCKET).exists(v.data.imagePath);
  if (exists.error || !exists.data) return PHOTO_MISSING;

  // Оновлення картки каталогу й тегів (лише автор) — одна транзакція; RPC повертає старий image_path.
  const res = await supabase.rpc("update_catalog_card", { p_id: id, ...cardParams(v.data) });
  if (res.error) {
    // 42501 з RPC: картки немає або вона чужа.
    if (res.error.code === "42501") {
      return { status: "error", message: NOT_FOUND_OR_FORBIDDEN };
    }
    return dbError("update", res.error);
  }

  const oldPath = typeof res.data === "string" ? res.data : null;
  if (oldPath && oldPath !== v.data.imagePath && oldPath.startsWith(`${user.id}/`)) {
    const rm = await supabase.storage.from(CARD_BUCKET).remove([oldPath]);
    if (rm.error) console.error("updateCard: old photo cleanup failed", rm.error);
  }

  revalidateAll();
  return { status: "success", message: "Збережено" };
}

export async function deleteCard(
  _prev: CardFormState,
  formData: FormData,
): Promise<CardFormState> {
  const user = await requireUser();
  const id = str(formData, "id");
  if (!isUuid(id)) return BAD_ID;

  const supabase = await createClient();
  const res = await supabase
    .from("cards")
    .delete()
    .eq("id", id)
    .select("id, image_path")
    .returns<{ id: string; image_path: string }[]>();
  if (res.error) return dbError("delete", res.error);
  const row = res.data?.[0];
  if (!row) return { status: "error", message: NOT_FOUND_OR_FORBIDDEN };

  if (row.image_path.startsWith(`${user.id}/`)) {
    const rm = await supabase.storage.from(CARD_BUCKET).remove([row.image_path]);
    if (rm.error) console.error("deleteCard: photo cleanup failed", rm.error);
  }

  revalidateAll();
  redirect("/cards");
}
