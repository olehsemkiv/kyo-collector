"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import {
  catalogErrorMessage,
  NOT_FOUND_OR_FORBIDDEN,
  type CatalogEntity,
  type CatalogOp,
} from "@/lib/catalog/errors";
import {
  isUuid,
  validateAlbumInput,
  validateGroupName,
  validateMemberName,
  validateTagName,
  type NameValidation,
} from "@/lib/catalog/validation";

export type CatalogFormState = {
  status: "idle" | "success" | "error";
  message?: string;
  errors?: Record<string, string>;
  /** Надіслані значення полів; клієнтський хук додає їх при помилці, щоб не втратити введене. */
  values?: Record<string, string>;
};

type DbResult = {
  data: { id: string }[] | null;
  error: { code?: string } | null;
};

const BAD_ID: CatalogFormState = { status: "error", message: "Некоректний запис" };

function str(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "");
}

function finish(
  res: DbResult,
  entity: CatalogEntity,
  op: CatalogOp,
  fieldKey: string,
): CatalogFormState {
  if (res.error) {
    const message = catalogErrorMessage(entity, op, res.error.code);
    // Помилки валідації/дубля показуємо під полем, решту — загальним повідомленням.
    if (op !== "delete" && res.error.code === "23505") {
      return { status: "error", errors: { [fieldKey]: message } };
    }
    return { status: "error", message };
  }
  if (!res.data?.length) return { status: "error", message: NOT_FOUND_OR_FORBIDDEN };
  revalidatePath("/catalog");
  return { status: "success" };
}

function nameErrors(v: NameValidation): CatalogFormState | null {
  return v.ok ? null : { status: "error", errors: v.errors };
}

// ---- Групи ----

export async function createGroup(
  _prev: CatalogFormState,
  formData: FormData,
): Promise<CatalogFormState> {
  await requireUser();
  const v = validateGroupName(str(formData, "name"));
  if (!v.ok) return nameErrors(v)!;
  const supabase = await createClient();
  const res = await supabase.from("groups").insert({ name: v.data }).select("id");
  return finish(res, "group", "create", "name");
}

export async function renameGroup(
  _prev: CatalogFormState,
  formData: FormData,
): Promise<CatalogFormState> {
  await requireUser();
  const id = str(formData, "id");
  if (!isUuid(id)) return BAD_ID;
  const v = validateGroupName(str(formData, "name"));
  if (!v.ok) return nameErrors(v)!;
  const supabase = await createClient();
  const res = await supabase
    .from("groups")
    .update({ name: v.data })
    .eq("id", id)
    .select("id");
  return finish(res, "group", "update", "name");
}

export async function deleteGroup(
  _prev: CatalogFormState,
  formData: FormData,
): Promise<CatalogFormState> {
  await requireUser();
  const id = str(formData, "id");
  if (!isUuid(id)) return BAD_ID;
  const supabase = await createClient();
  const res = await supabase.from("groups").delete().eq("id", id).select("id");
  const state = finish(res, "group", "delete", "name");
  if (state.status === "error") return state;
  redirect("/catalog");
}

// ---- Учасниці ----

export async function createMember(
  _prev: CatalogFormState,
  formData: FormData,
): Promise<CatalogFormState> {
  await requireUser();
  const groupId = str(formData, "groupId");
  if (!isUuid(groupId)) return BAD_ID;
  const v = validateMemberName(str(formData, "name"));
  if (!v.ok) return nameErrors(v)!;
  const supabase = await createClient();
  const res = await supabase
    .from("members")
    .insert({ group_id: groupId, name: v.data })
    .select("id");
  return finish(res, "member", "create", "name");
}

export async function renameMember(
  _prev: CatalogFormState,
  formData: FormData,
): Promise<CatalogFormState> {
  await requireUser();
  const id = str(formData, "id");
  if (!isUuid(id)) return BAD_ID;
  const v = validateMemberName(str(formData, "name"));
  if (!v.ok) return nameErrors(v)!;
  const supabase = await createClient();
  const res = await supabase
    .from("members")
    .update({ name: v.data })
    .eq("id", id)
    .select("id");
  return finish(res, "member", "update", "name");
}

export async function deleteMember(
  _prev: CatalogFormState,
  formData: FormData,
): Promise<CatalogFormState> {
  await requireUser();
  const id = str(formData, "id");
  if (!isUuid(id)) return BAD_ID;
  const supabase = await createClient();
  const res = await supabase.from("members").delete().eq("id", id).select("id");
  return finish(res, "member", "delete", "name");
}

// ---- Альбоми ----

export async function createAlbum(
  _prev: CatalogFormState,
  formData: FormData,
): Promise<CatalogFormState> {
  await requireUser();
  const groupId = str(formData, "groupId");
  if (!isUuid(groupId)) return BAD_ID;
  const v = validateAlbumInput({
    title: str(formData, "title"),
    year: str(formData, "year"),
  });
  if (!v.ok) return { status: "error", errors: v.errors };
  const supabase = await createClient();
  const res = await supabase
    .from("albums")
    .insert({ group_id: groupId, title: v.data.title, year: v.data.year })
    .select("id");
  return finish(res, "album", "create", "title");
}

export async function updateAlbum(
  _prev: CatalogFormState,
  formData: FormData,
): Promise<CatalogFormState> {
  await requireUser();
  const id = str(formData, "id");
  if (!isUuid(id)) return BAD_ID;
  const v = validateAlbumInput({
    title: str(formData, "title"),
    year: str(formData, "year"),
  });
  if (!v.ok) return { status: "error", errors: v.errors };
  const supabase = await createClient();
  const res = await supabase
    .from("albums")
    .update({ title: v.data.title, year: v.data.year })
    .eq("id", id)
    .select("id");
  return finish(res, "album", "update", "title");
}

export async function deleteAlbum(
  _prev: CatalogFormState,
  formData: FormData,
): Promise<CatalogFormState> {
  await requireUser();
  const id = str(formData, "id");
  if (!isUuid(id)) return BAD_ID;
  const supabase = await createClient();
  const res = await supabase.from("albums").delete().eq("id", id).select("id");
  return finish(res, "album", "delete", "title");
}

// ---- Теги ----

export async function createTag(
  _prev: CatalogFormState,
  formData: FormData,
): Promise<CatalogFormState> {
  await requireUser();
  const v = validateTagName(str(formData, "name"));
  if (!v.ok) return nameErrors(v)!;
  const supabase = await createClient();
  const res = await supabase.from("tags").insert({ name: v.data }).select("id");
  return finish(res, "tag", "create", "name");
}

export async function renameTag(
  _prev: CatalogFormState,
  formData: FormData,
): Promise<CatalogFormState> {
  await requireUser();
  const id = str(formData, "id");
  if (!isUuid(id)) return BAD_ID;
  const v = validateTagName(str(formData, "name"));
  if (!v.ok) return nameErrors(v)!;
  const supabase = await createClient();
  const res = await supabase
    .from("tags")
    .update({ name: v.data })
    .eq("id", id)
    .select("id");
  return finish(res, "tag", "update", "name");
}

export async function deleteTag(
  _prev: CatalogFormState,
  formData: FormData,
): Promise<CatalogFormState> {
  await requireUser();
  const id = str(formData, "id");
  if (!isUuid(id)) return BAD_ID;
  const supabase = await createClient();
  const res = await supabase.from("tags").delete().eq("id", id).select("id");
  return finish(res, "tag", "delete", "name");
}
