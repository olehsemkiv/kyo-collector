import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { ruleToRpcArgs, type TemplateRule } from "@/lib/templates/rule";
import type { RuleItem } from "@/lib/types/template";

// Викликати після requireUser()/resolveViewOwner (там `await connection()`).

const load = cache(
  async (
    ownerId: string,
    ruleJson: string,
  ): Promise<{ items: RuleItem[]; matchedTotal: number; error: boolean }> => {
    const rule = JSON.parse(ruleJson) as TemplateRule;
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("template_rule_items", {
      p_owner: ownerId,
      ...ruleToRpcArgs(rule),
      p_limit: 1000,
    });
    if (error) {
      console.error("listRuleItems failed", error);
      return { items: [], matchedTotal: 0, error: true };
    }
    const items = (data ?? []) as RuleItem[];
    return { items, matchedTotal: items[0]?.matched_total ?? 0, error: false };
  },
);

/** Картки, що підходять під правило, зі статусами колекції `ownerId` (до 1000, новіші альбоми першими). */
export function listRuleItems(rule: TemplateRule, ownerId: string) {
  return load(ownerId, JSON.stringify(rule));
}
