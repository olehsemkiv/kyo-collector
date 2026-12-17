"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/dal";
import { isUuid } from "@/lib/catalog/validation";
import { createClient } from "@/lib/supabase/server";
import { freezePayload } from "@/lib/templates/dynamic-sections";
import {
  TEMPLATE_FREEZE_TOO_BIG,
  TEMPLATE_KIND_CHANGED,
  TEMPLATE_NOT_FOUND_OR_FORBIDDEN,
  templateErrorMessage,
} from "@/lib/templates/errors";
import { getTemplate } from "@/lib/templates/queries";
import { revalidateTemplates } from "@/lib/templates/revalidate";
import { listRuleItems } from "@/lib/templates/rule-queries";
import { ruleToRpcArgs, TEMPLATE_RULE_LIMITS, validateDynamicPayload } from "@/lib/templates/rule";
import { validateTemplatePayload } from "@/lib/templates/validation";

export type SaveDynamicResult =
  | { ok: true; id: string }
  | { ok: false; message: string; errors?: string[] };

/** Створює (`id = null`) або перезберігає динамічний темплейт автора одним RPC `save_dynamic_template`. */
export async function saveDynamicTemplate(
  id: string | null,
  payload: unknown,
): Promise<SaveDynamicResult> {
  await requireUser();
  if (id !== null && (typeof id !== "string" || !isUuid(id))) {
    return { ok: false, message: "Некоректний темплейт" };
  }
  const v = validateDynamicPayload(payload);
  if (!v.ok) return { ok: false, message: v.errors[0], errors: v.errors };

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_dynamic_template", {
    p_id: id === null ? null : id.toLowerCase(),
    p_title: v.data.title,
    p_description: v.data.description,
    ...ruleToRpcArgs(v.data.rule),
  });
  if (error) return { ok: false, message: templateErrorMessage("saveDynamic", error) };
  if (typeof data !== "string") return { ok: false, message: templateErrorMessage("saveDynamic", {}) };
  revalidateTemplates();
  return { ok: true, id: data };
}

export type FreezeState = { message: string | null };

/**
 * «Заморозити»: динамічний темплейт автора -> звичайний із поточними картками (розділи за альбомами).
 * Для `useActionState` + `ConfirmForm` (поле `templateId`). Успіх = redirect на сторінку темплейту.
 */
export async function freezeTemplate(_prev: FreezeState, formData: FormData): Promise<FreezeState> {
  const user = await requireUser();
  const raw = formData.get("templateId");
  if (typeof raw !== "string" || !isUuid(raw)) return { message: "Некоректний темплейт" };
  const id = raw.toLowerCase();

  const template = await getTemplate(id);
  if (!template || template.created_by !== user.id) return { message: TEMPLATE_NOT_FOUND_OR_FORBIDDEN };
  if (template.kind !== "dynamic" || !template.rule) return { message: TEMPLATE_KIND_CHANGED };

  const res = await listRuleItems(template.rule, user.id);
  if (res.error) return { message: templateErrorMessage("freeze", {}) };
  if (res.matchedTotal > TEMPLATE_RULE_LIMITS.cardsTotal) return { message: TEMPLATE_FREEZE_TOO_BIG };

  const frozen = freezePayload(res.items);
  if (!frozen.ok) return { message: TEMPLATE_FREEZE_TOO_BIG };
  const v = validateTemplatePayload({
    title: template.title,
    description: template.description,
    sections: frozen.sections,
  });
  if (!v.ok) return { message: v.errors[0] };

  const supabase = await createClient();
  const { error } = await supabase.rpc("freeze_template", { p_id: id, p_sections: v.data.sections });
  if (error) return { message: templateErrorMessage("freeze", error) };
  revalidateTemplates();
  redirect(`/templates/${id}`);
}
