"use client";

import { useEffect, useRef, useState } from "react";
import { fetchRulePreview } from "@/lib/templates/rule-preview-client";
import { ruleKey, type TemplateRule } from "@/lib/templates/rule";
import type { RuleItem } from "@/lib/types/template";

export type RulePreviewState = {
  state: "idle" | "loading" | "ready" | "error";
  /** Йде оновлення, а показано попередній результат (без стрибка макета). */
  refreshing?: boolean;
  items: RuleItem[];
  /** Скільки карток підходить усього (не лише показано). */
  total: number;
};

type Loaded = { key: string; items: RuleItem[]; total: number; error: boolean };

const DEBOUNCE_MS = 400;

/**
 * Живий перегляд правила: запит `template_rule_items` з debounce 400 мс. Відповідь на застарілий запит відкидається
 * (прапорець `cancelled` у cleanup ефекту). `enabled = false` (гурт не обрано, режим «Лише вибрані» без вибору) — `idle`.
 */
export function useRulePreview({
  userId,
  rule,
  enabled,
}: {
  userId: string;
  rule: TemplateRule;
  enabled: boolean;
}): RulePreviewState {
  const key = enabled ? ruleKey(rule) : "";
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // Актуальне правило для запиту (читається лише в таймері, не під час рендера); ключ змінюється разом із ним.
  const ruleRef = useRef(rule);
  useEffect(() => {
    ruleRef.current = rule;
  });

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      let res: Awaited<ReturnType<typeof fetchRulePreview>> = null;
      try {
        res = await fetchRulePreview(userId, ruleRef.current);
      } catch {
        res = null;
      }
      if (cancelled) return;
      setLoaded(
        res
          ? { key, items: res.items, total: res.total, error: false }
          : { key, items: [], total: 0, error: true },
      );
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [key, userId]);

  if (!key) return { state: "idle", items: [], total: 0 };
  if (!loaded) return { state: "loading", items: [], total: 0 };
  // Stale-while-revalidate: поки йде новий запит, лишаємо попередній успішний результат (приглушений).
  if (loaded.key !== key) {
    return loaded.error
      ? { state: "loading", items: [], total: 0 }
      : { state: "ready", refreshing: true, items: loaded.items, total: loaded.total };
  }
  return { state: loaded.error ? "error" : "ready", items: loaded.items, total: loaded.total };
}
