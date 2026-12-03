"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { setCardFeatured } from "@/app/(app)/cards/collection-actions";

/** Зірочка «у вітрину». `icon` — на плитці; `full` — на сторінці картки. */
export function FeatureToggle({
  cardId,
  featured,
  caption,
  variant = "icon",
}: {
  cardId: string;
  featured: boolean;
  caption?: string;
  variant?: "icon" | "full";
}) {
  const [optimistic, setOptimistic] = useOptimistic(featured);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  // Стабільний підпис: стан передає лише aria-pressed.
  const stableLabel = caption ? `У вітрині: ${caption}` : "У вітрині";

  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(null), 4000);
    return () => clearTimeout(t);
  }, [error]);

  function toggle() {
    if (busy.current) return;
    busy.current = true;
    const next = !optimistic;
    setError(null);
    startTransition(async () => {
      setOptimistic(next);
      const res = await setCardFeatured(cardId, next);
      if (!res.ok) setError(res.message);
      busy.current = false;
    });
  }

  const focus =
    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900";

  if (variant === "full") {
    return (
      <div className="space-y-1">
        <button
          type="button"
          onClick={toggle}
          aria-disabled={pending}
          aria-pressed={optimistic}
          className={`rounded-md border border-zinc-300 px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 aria-disabled:opacity-60 ${focus}`}
        >
          <span aria-hidden="true">{optimistic ? "★" : "☆"}</span> У вітрині
        </button>
        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={toggle}
        aria-disabled={pending}
        aria-pressed={optimistic}
        aria-label={stableLabel}
        className={`group absolute right-0 top-0 flex size-11 items-center justify-center rounded-full text-lg leading-none aria-disabled:opacity-60 ${
          optimistic ? "text-amber-500" : "text-zinc-500"
        } ${focus}`}
      >
        <span
          aria-hidden="true"
          className="flex size-8 items-center justify-center rounded-full bg-white/90 shadow-sm group-hover:bg-white"
        >
          {optimistic ? "★" : "☆"}
        </span>
      </button>
      {error && (
        <p
          role="alert"
          className="absolute inset-x-1 top-11 rounded bg-red-50 px-2 py-1 text-xs text-red-700 shadow-sm"
        >
          {error}
        </p>
      )}
    </>
  );
}
