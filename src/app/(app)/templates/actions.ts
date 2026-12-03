"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/dal";
import { isUuid } from "@/lib/catalog/validation";
import { createClient } from "@/lib/supabase/server";
import { TEMPLATE_NOT_FOUND_OR_FORBIDDEN, templateErrorMessage } from "@/lib/templates/errors";
import { revalidateTemplates } from "@/lib/templates/revalidate";
import { validateTemplatePayload } from "@/lib/templates/validation";

export type SaveTemplateResult =
  | { ok: true; id: string }
  | { ok: false; message: string; errors?: string[] };

/** Створює (`id = null`) або перезберігає темплейт автора одним RPC `save_template`. */
export async function saveTemplate(
  id: string | null,
  payload: unknown,
): Promise<SaveTemplateResult> {
  await requireUser();
  if (id !== null && (typeof id !== "string" || !isUuid(id))) {
    return { ok: false, message: "Некоректний темплейт" };
  }
  const v = validateTemplatePayload(payload);
  if (!v.ok) return { ok: false, message: v.errors[0], errors: v.errors };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_template", {
    p_id: id === null ? null : id.toLowerCase(),
    p_title: v.data.title,
    p_description: v.data.description,
    p_sections: v.data.sections,
  });
  if (error) return { ok: false, message: templateErrorMessage("save", error) };
  if (typeof data !== "string") return { ok: false, message: templateErrorMessage("save", {}) };
  revalidateTemplates();
  return { ok: true, id: data };
}

/** Видаляє темплейт (лише автор). У разі успіху редіректить на `/templates`. */
export async function deleteTemplate(id: string): Promise<{ ok: false; message: string }> {
  const user = await requireUser();
  if (typeof id !== "string" || !isUuid(id)) return { ok: false, message: "Некоректний темплейт" };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("templates")
    .delete()
    .eq("id", id.toLowerCase())
    .eq("created_by", user.id)
    .select("id");
  if (error) return { ok: false, message: templateErrorMessage("delete", error) };
  if (!data || data.length === 0) return { ok: false, message: TEMPLATE_NOT_FOUND_OR_FORBIDDEN };
  revalidateTemplates();
  redirect("/templates");
}
