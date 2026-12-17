"use client";

import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { Star } from "lucide-react";
import { PhotoBadge } from "@/components/ui/photo-badge";
import { Button } from "@/components/ui/button";
import { InlineAlert } from "@/components/ui/inline-alert";
import { setCardFeatured } from "@/app/(app)/cards/collection-actions";
import { actionErrorMessage } from "@/lib/net/action-error";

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
      try {
        const res = await setCardFeatured(cardId, next);
        if (!res.ok) setError(res.message);
      } catch (e) {
        setError(actionErrorMessage(e));
      } finally {
        busy.current = false;
      }
    });
  }

  if (variant === "full") {
    return (
      <div className="space-y-1">
        <Button
          variant="secondary"
          onClick={toggle}
          aria-disabled={pending}
          aria-pressed={optimistic}
          icon={Star}
          className={optimistic ? "[&_svg]:fill-current" : undefined}
        >
          У вітрині
        </Button>
        {error && <InlineAlert tone="danger">{error}</InlineAlert>}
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
        className="group absolute right-1 top-1 flex size-11 items-center justify-center rounded-full interactive focus-visible:focus-ring aria-disabled:opacity-60"
      >
        <PhotoBadge
          shape="circle"
          tone={optimistic ? "shipping" : "neutral"}
          icon={Star}
          iconClassName={optimistic ? "fill-current" : undefined}
          className="interactive group-hover:ring-2 group-hover:ring-photo-shipping"
        />
      </button>
      {error && (
        <p
          role="alert"
          className="absolute inset-x-3 top-14 rounded-control bg-danger-soft px-2 py-1 text-xs text-danger-ink shadow-pop"
        >
          {error}
        </p>
      )}
    </>
  );
}
