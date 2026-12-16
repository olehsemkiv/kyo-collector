"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import {
  catalogErrorMessage,
  catalogImageErrorMessage,
  NOT_FOUND_OR_FORBIDDEN,
  type CatalogEntity,
  type CatalogOp,
} from "@/lib/catalog/errors";
import { sanitizeCoverColor } from "@/lib/catalog/cover-color";
import { CATALOG_BUCKET, isOwnCatalogPath } from "@/lib/catalog/images";
import {
  isUuid,
  validateAlbumInput,
  validateGroupKind,
  validateGroupName,
  validateMemberName,
  validateTagName,
  type NameValidation,
} from "@/lib/catalog/validation";

/** Сторінки гуртів (мої й друзів) показують дані каталогу: обкладинки, назви, учасниць. */
function revalidateGroupPages() {
  revalidatePath("/groups", "layout");
  revalidatePath("/u/[username]/groups", "layout");
}

export type CatalogFormState = {
  status: "idle" | "success" | "error";
  message?: string;
  errors?: Record<string, string>;
  /** Надіслані значення полів; клієнтський хук додає їх при помилці, щоб не втратити введене. */
  values?: Record<string, string>;
  /** Id створеного запису (лише createGroup), щоб клієнт відкрив новий гурт. */
  id?: string;
};

type DbResult = {
  data: { id: string }[] | null;
  error: { code?: string; message?: string } | null;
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
    const message = catalogErrorMessage(entity, op, res.error.code, res.error.message);
    // Помилки валідації/дубля показуємо під полем, решту — загальним повідомленням.
    if (op !== "delete" && res.error.code === "23505") {
      return { status: "error", errors: { [fieldKey]: message } };
    }
    return { status: "error", message };
  }
  if (!res.data?.length) return { status: "error", message: NOT_FOUND_OR_FORBIDDEN };
  revalidatePath("/add/catalog");
  revalidatePath("/add/tags");
  revalidatePath("/add");
  revalidatePath("/catalog");
  revalidateGroupPages();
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
  const kind = validateGroupKind(str(formData, "kind"));
  if (!kind.ok) return { status: "error", message: kind.errors.kind };
  const supabase = await createClient();
  const res = await supabase
    .from("groups")
    .insert({ name: v.data, kind: kind.data })
    .select("id");
  const state = finish(res, "group", "create", "name");
  const id = (res.data as { id: string }[] | null)?.[0]?.id;
  return state.status === "success" && id ? { ...state, id } : state;
}

/** Зміна типу гурт <-> соло (лише автор; решту робить тригер у БД). */
export async function setGroupKind(
  _prev: CatalogFormState,
  formData: FormData,
): Promise<CatalogFormState> {
  await requireUser();
  const id = str(formData, "id");
  if (!isUuid(id)) return BAD_ID;
  const kind = validateGroupKind(str(formData, "kind"));
  if (!kind.ok) return { status: "error", message: kind.errors.kind };
  const supabase = await createClient();
  const res = await supabase
    .from("groups")
    .update({ kind: kind.data })
    .eq("id", id)
    .select("id");
  const state = finish(res, "group", "update", "name");
  if (state.status === "success") {
    revalidateGroupPages();
    revalidatePath("/cards");
    revalidatePath("/add");
    revalidatePath("/catalog");
  }
  return state;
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
  const user = await requireUser();
  const id = str(formData, "id");
  if (!isUuid(id)) return BAD_ID;
  const supabase = await createClient();
  // Учасницю соло видаляє тригер разом із групою, тож шлях її фото (і фото самого гурту) читаємо наперед.
  const [{ data: photos }, { data: groupRow }] = await Promise.all([
    supabase
      .from("members")
      .select("photo_path")
      .eq("group_id", id)
      .returns<{ photo_path: string | null }[]>(),
    supabase.from("groups").select("photo_path").eq("id", id).maybeSingle<{ photo_path: string | null }>(),
  ]);
  const res = await supabase.from("groups").delete().eq("id", id).select("id");
  const state = finish(res, "group", "delete", "name");
  if (state.status === "error") return state;
  await removeOwnFiles(
    user.id,
    [...(photos ?? []).map((p) => p.photo_path), groupRow?.photo_path ?? null],
  );
  redirect("/add/catalog");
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
  const user = await requireUser();
  const id = str(formData, "id");
  if (!isUuid(id)) return BAD_ID;
  const supabase = await createClient();
  const res = await supabase
    .from("members")
    .delete()
    .eq("id", id)
    .select("id, photo_path");
  const state = finish(res, "member", "delete", "name");
  if (state.status === "success") {
    await removeOwnFiles(user.id, (res.data ?? []).map((r) => r.photo_path));
  }
  return state;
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
    releaseDate: str(formData, "releaseDate"),
  });
  if (!v.ok) return { status: "error", errors: v.errors };
  const supabase = await createClient();
  const res = await supabase
    .from("albums")
    .insert({
      group_id: groupId,
      title: v.data.title,
      release_date: v.data.releaseDate,
    })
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
    releaseDate: str(formData, "releaseDate"),
  });
  if (!v.ok) return { status: "error", errors: v.errors };
  const supabase = await createClient();
  const res = await supabase
    .from("albums")
    .update({ title: v.data.title, release_date: v.data.releaseDate })
    .eq("id", id)
    .select("id");
  return finish(res, "album", "update", "title");
}

export async function deleteAlbum(
  _prev: CatalogFormState,
  formData: FormData,
): Promise<CatalogFormState> {
  const user = await requireUser();
  const id = str(formData, "id");
  if (!isUuid(id)) return BAD_ID;
  const supabase = await createClient();
  const res = await supabase
    .from("albums")
    .delete()
    .eq("id", id)
    .select("id, cover_path");
  const state = finish(res, "album", "delete", "title");
  if (state.status === "success") {
    await removeOwnFiles(user.id, (res.data ?? []).map((r) => r.cover_path));
  }
  return state;
}

// ---- Зображення (обкладинки альбомів, фото учасниць і гуртів) ----

export type CatalogImageResult = { status: "success" } | { status: "error"; message: string };

const IMAGE_TARGETS = {
  album: { table: "albums", column: "cover_path" },
  member: { table: "members", column: "photo_path" },
  group: { table: "groups", column: "photo_path" },
} as const;

export type CatalogImageKind = keyof typeof IMAGE_TARGETS;

/** Видаляє зі Storage лише файли у папці користувача; помилки лише логуємо. */
async function removeOwnFiles(userId: string, paths: (string | null | undefined)[]) {
  const own = paths.filter(
    (p): p is string => !!p && isOwnCatalogPath(p, userId),
  );
  if (own.length === 0) return;
  const supabase = await createClient();
  const { error } = await supabase.storage.from(CATALOG_BUCKET).remove(own);
  if (error) console.error("catalog image cleanup failed", error);
}

async function writeCatalogImage(
  input: { kind: string; id: string; path: string | null; color?: unknown },
): Promise<CatalogImageResult> {
  const user = await requireUser();
  const { kind, id, path } = input;
  if (kind !== "album" && kind !== "member" && kind !== "group") {
    return { status: "error", message: BAD_ID.message! };
  }
  if (!isUuid(id)) return { status: "error", message: BAD_ID.message! };
  if (path !== null && !isOwnCatalogPath(path, user.id)) {
    return { status: "error", message: "Некоректний файл" };
  }
  const { table, column } = IMAGE_TARGETS[kind];
  const supabase = await createClient();

  if (path !== null) {
    const { data: exists } = await supabase.storage.from(CATALOG_BUCKET).exists(path);
    if (!exists) return { status: "error", message: "Файл не знайдено. Спробуйте ще раз." };
  }

  const { data: current, error: readError } = await supabase
    .from(table)
    .select(`id, ${column}${kind === "member" ? ", group_id" : kind === "group" ? ", kind" : ""}`)
    .eq("id", id)
    .maybeSingle<Record<string, string | null>>();
  if (readError) {
    console.error("catalog image read failed", readError);
    return { status: "error", message: catalogImageErrorMessage(readError.code) };
  }
  if (!current) return { status: "error", message: NOT_FOUND_OR_FORBIDDEN };
  // Фото соло-виконавця — це фото його учасниці; другого джерела не допускаємо.
  if (kind === "group" && current.kind === "solo") {
    return { status: "error", message: "Фото соло-виконавця — це фото учасниці" };
  }
  const oldPath = current[column] ?? null;

  const { data: updated, error } = await supabase
    .from(table)
    // Колір шматка діаграми живе поруч з обкладинкою: ставиться разом із нею, прибирається разом із нею.
    .update(kind === "album" ? { [column]: path, cover_color: path === null ? null : sanitizeCoverColor(input.color) } : { [column]: path })
    .eq("id", id)
    .select("id");
  if (error) {
    console.error("catalog image update failed", error);
    return { status: "error", message: catalogImageErrorMessage(error.code) };
  }
  if (!updated?.length) return { status: "error", message: NOT_FOUND_OR_FORBIDDEN };

  if (oldPath && oldPath !== path) await removeOwnFiles(user.id, [oldPath]);
  revalidatePath("/add/catalog");
  revalidatePath("/add");
  revalidatePath("/catalog");
  revalidatePath("/cards");
  revalidatePath("/");
  revalidateGroupPages();
  return { status: "success" };
}

/** Ставить або замінює зображення (файл уже завантажено клієнтом у свою папку). */
export async function setCatalogImage(input: {
  kind: CatalogImageKind;
  id: string;
  path: string;
  /** Лише для обкладинки альбому: домінантний колір `#rrggbb` (клієнт рахує з стиснутого фото). */
  color?: string | null;
}): Promise<CatalogImageResult> {
  return writeCatalogImage(input);
}

export async function removeCatalogImage(input: {
  kind: CatalogImageKind;
  id: string;
}): Promise<CatalogImageResult> {
  return writeCatalogImage({ ...input, path: null });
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
