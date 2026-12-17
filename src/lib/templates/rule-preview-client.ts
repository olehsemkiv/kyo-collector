import { createClient } from "@/lib/supabase/client";
import { ruleToRpcArgs, TEMPLATE_RULE_LIMITS, type TemplateRule } from "@/lib/templates/rule";
import type { RuleItem } from "@/lib/types/template";

/** Браузерний виклик `template_rule_items` для живого перегляду у формі (RLS: читають усі з білого списку). */
export async function fetchRulePreview(
  ownerId: string,
  rule: TemplateRule,
  limit: number = TEMPLATE_RULE_LIMITS.previewCards,
): Promise<{ items: RuleItem[]; total: number } | null> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("template_rule_items", {
    p_owner: ownerId,
    ...ruleToRpcArgs(rule),
    p_limit: limit,
  });
  if (error) return null;
  const items = (data ?? []) as RuleItem[];
  return { items, total: items[0]?.matched_total ?? 0 };
}
