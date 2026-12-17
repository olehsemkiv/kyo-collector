import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { ruleFromRow, type RuleRow } from "@/lib/templates/rule";
import type {
  TemplateDetail,
  TemplateItem,
  TemplateKind,
  TemplateScope,
  TemplateSection,
  TemplateSummary,
} from "@/lib/types/template";

// Усі функції викликають після requireUser()/resolveViewOwner (там `await connection()`).

export const listTemplates = cache(
  async (
    ownerId: string,
    scope: TemplateScope,
    /** Лише цей темплейт (для сторінки перегляду). */
    templateId?: string,
  ): Promise<{ items: TemplateSummary[]; error: boolean }> => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("template_list", {
      p_owner: ownerId,
      p_scope: scope,
      ...(templateId ? { p_template_id: templateId } : {}),
    });
    if (error) {
      console.error("listTemplates failed", error);
      return { items: [], error: true };
    }
    return { items: (data ?? []) as TemplateSummary[], error: false };
  },
);

type RawDetail = RuleRow & {
  kind: TemplateKind;
  id: string;
  title: string;
  description: string | null;
  created_by: string;
  updated_at: string;
  author: TemplateDetail["author"] | null;
  sections: TemplateSection[] | null;
};

/** `null` — темплейту немає (404). Помилка БД кидає (її покаже error.tsx). */
export const getTemplate = cache(async (id: string): Promise<TemplateDetail | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("templates")
    .select(
      "id, title, description, created_by, updated_at, kind, rule_group_id, rule_member_ids, rule_album_ids, rule_album_none, rule_exclude_album_ids, rule_exclude_album_none, rule_tag_ids, rule_exclude_tag_ids, author:profiles!templates_created_by_fkey(id, username, display_name, avatar_url), sections:template_sections(id, title, position, album:albums(id, title, year, cover_path))",
    )
    .eq("id", id)
    .order("position", { referencedTable: "template_sections" })
    .maybeSingle<RawDetail>();
  if (error) {
    console.error("getTemplate failed", error);
    throw new Error("Не вдалося завантажити темплейт");
  }
  if (!data || !data.author) return null;
  return {
    id: data.id,
    title: data.title,
    description: data.description,
    created_by: data.created_by,
    updated_at: data.updated_at,
    author: data.author,
    sections: data.sections ?? [],
    kind: data.kind,
    rule: data.kind === "dynamic" ? ruleFromRow(data) : null,
  };
});

export const listTemplateItems = cache(
  async (
    templateId: string,
    ownerId: string,
  ): Promise<{ items: TemplateItem[]; error: boolean }> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .rpc("template_items", { p_template_id: templateId, p_owner: ownerId });
    if (error) {
      console.error("listTemplateItems failed", error);
      return { items: [], error: true };
    }
    return { items: (data ?? []) as TemplateItem[], error: false };
  },
);
