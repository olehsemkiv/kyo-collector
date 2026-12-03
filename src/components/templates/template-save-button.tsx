"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import {
  addTemplateToMine,
  removeTemplateFromMine,
} from "@/app/(app)/templates/save-actions";
import { addAriaLabel, removeAriaLabel, SAVE_LABELS } from "@/lib/templates/save-state";

const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900";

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
      const res = next ? await addTemplateToMine(templateId) : await removeTemplateFromMine(templateId);
      if (!res.ok) setError(res.message);
      busy.current = false;
    });
  }

  const size = variant === "full" ? "px-3 py-2" : "px-2.5 py-1.5";
  const base = `rounded-md border text-sm font-medium aria-disabled:opacity-60 ${size} ${FOCUS}`;

  return (
    <div className="space-y-1" aria-live="polite">
      {optimistic ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-green-800">{SAVE_LABELS.saved}</span>
          <button
            type="button"
            onClick={() => run(false)}
            aria-disabled={pending}
            aria-label={removeAriaLabel(title)}
            className={`${base} border-zinc-300 text-zinc-700 hover:bg-zinc-50`}
          >
            {variant === "full" ? SAVE_LABELS.remove : "Прибрати"}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => run(true)}
          aria-disabled={pending}
          aria-label={addAriaLabel(title)}
          className={`${base} border-zinc-900 bg-zinc-900 text-white hover:bg-zinc-700`}
        >
          {SAVE_LABELS.add}
        </button>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
