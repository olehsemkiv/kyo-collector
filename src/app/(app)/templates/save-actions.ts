"use server";

import { requireUser } from "@/lib/auth/dal";
import { isUuid } from "@/lib/catalog/validation";
import { createClient } from "@/lib/supabase/server";
import { templateErrorMessage } from "@/lib/templates/errors";
import { revalidateTemplates } from "@/lib/templates/revalidate";

export type SaveResult = { ok: true; saved: boolean } | { ok: false; message: string };

const BAD_ID: SaveResult = { ok: false, message: "Некоректний темплейт" };

/** «Додати до моїх». */
export async function addTemplateToMine(templateId: string): Promise<SaveResult> {
  await requireUser();
  if (!isUuid(templateId)) return BAD_ID;
  const supabase = await createClient();
  const { error } = await supabase.from("template_saves").insert({ template_id: templateId });
  // 23505 = уже в моїх (подвійний клік, інша вкладка) — ідемпотентно, теж успіх.
  if (error && error.code !== "23505") {
    return { ok: false, message: templateErrorMessage("add", error) };
  }
  revalidateTemplates();
  return { ok: true, saved: true };
}

/** «Прибрати з моїх». Ідемпотентно: 0 рядків — теж успіх. */
export async function removeTemplateFromMine(templateId: string): Promise<SaveResult> {
  const user = await requireUser();
  if (!isUuid(templateId)) return BAD_ID;
  const supabase = await createClient();
  const { error } = await supabase
    .from("template_saves")
    .delete()
    .eq("user_id", user.id)
    .eq("template_id", templateId);
  if (error) return { ok: false, message: templateErrorMessage("remove", error) };
  revalidateTemplates();
  return { ok: true, saved: false };
}
