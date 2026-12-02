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
  validateCardInput,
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

function parse(formData: FormData, userId: string) {
  return validateCardInput(cardRawFromFormData(formData), userId);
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
    p_quantity: d.quantity,
    p_note: d.note,
    p_tag_ids: d.tagIds,
  };
}

// Статистика живе на /, /u/[username] і /groups/[id]; layout-wide не потрібен.
function revalidateStats() {
  revalidatePath("/");
  revalidatePath("/u/[username]", "page");
  revalidatePath("/groups/[id]", "page");
}

export async function createCard(
  _prev: CardFormState,
  formData: FormData,
): Promise<CardFormState> {
  const user = await requireUser();
  const v = parse(formData, user.id);
  if (!v.ok) return { status: "error", errors: v.errors };

  const supabase = await createClient();
  const exists = await supabase.storage.from(CARD_BUCKET).exists(v.data.imagePath);
  if (exists.error || !exists.data) return PHOTO_MISSING;

  // Картка й теги створюються однією транзакцією (RPC); owner_id виставляє default auth.uid().
  const res = await supabase.rpc("create_card", cardParams(v.data));
  if (res.error || typeof res.data !== "string") return dbError("create", res.error ?? {});
  const id = res.data;

  revalidatePath("/cards");
  revalidateStats();
  redirect(`/cards/${id}`);
}

export async function updateCard(
  _prev: CardFormState,
  formData: FormData,
): Promise<CardFormState> {
  const user = await requireUser();
  const id = str(formData, "id");
  if (!isUuid(id)) return BAD_ID;
  const v = parse(formData, user.id);
  if (!v.ok) return { status: "error", errors: v.errors };

  const supabase = await createClient();
  const exists = await supabase.storage.from(CARD_BUCKET).exists(v.data.imagePath);
  if (exists.error || !exists.data) return PHOTO_MISSING;

  // Оновлення картки й тегів — одна транзакція; RPC повертає старий image_path.
  const res = await supabase.rpc("update_card", { p_id: id, ...cardParams(v.data) });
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

  revalidatePath("/cards");
  revalidatePath(`/cards/${id}`);
  revalidateStats();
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

  revalidatePath("/cards");
  revalidateStats();
  redirect("/cards");
}
