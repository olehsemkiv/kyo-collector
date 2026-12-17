"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  addTemplateToMine,
  removeTemplateFromMine,
} from "@/app/(app)/templates/save-actions";
import { actionErrorMessage } from "@/lib/net/action-error";
import { addAriaLabel, removeAriaLabel, SAVE_LABELS } from "@/lib/templates/save-state";

/** «Додати до моїх» / «У моїх ✓» + «Прибрати з моїх». `compact` — плитка, `full` — сторінка. */
export function TemplateSaveButton({
  templateId,
  title,
  saved,
  variant = "compact",
}: {
  templateId: string;
  title: string;
  saved: boolean;
  variant?: "compact" | "full";
}) {
  const [optimistic, setOptimistic] = useOptimistic(saved);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 5000);
    return () => clearTimeout(t);
  }, [error]);

  function run(next: boolean) {
    if (busy.current) return;
    busy.current = true;
    setError(null);
    startTransition(async () => {
      setOptimistic(next);
      try {
        const res = next ? await addTemplateToMine(templateId) : await removeTemplateFromMine(templateId);
        if (!res.ok) setError(res.message);
      } catch (e) {
        setError(actionErrorMessage(e));
      } finally {
        busy.current = false;
      }
    });
  }

  const size = variant === "full" ? "md" : "sm";

  return (
    <div className="space-y-1" aria-live="polite">
      {optimistic ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-have-ink">{SAVE_LABELS.saved}</span>
          <Button
            variant="secondary"
            size={size}
            onClick={() => run(false)}
            aria-disabled={pending}
            aria-label={removeAriaLabel(title)}
          >
            {variant === "full" ? SAVE_LABELS.remove : "Прибрати"}
          </Button>
        </div>
      ) : (
        <Button
          size={size}
          onClick={() => run(true)}
          aria-disabled={pending}
          aria-label={addAriaLabel(title)}
        >
          {SAVE_LABELS.add}
        </Button>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger-ink">
          {error}
        </p>
      )}
    </div>
  );
}
