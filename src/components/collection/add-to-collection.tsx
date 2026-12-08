"use client";

import { useState, useTransition } from "react";
import { submitAddToCollection } from "@/lib/collection/add-client";
import {
  COLLECTION_STATUSES,
  STATUS_LABELS,
  isCollectionStatus,
  type CollectionStatus,
} from "@/lib/collection/status";
import { Button } from "@/components/ui/button";
import { selectClasses } from "@/components/ui/form-controls";
import { StatusBadge } from "./status-badge";

/**
 * «Додати в колекцію» (статус + кнопка) для сторінки картки. Кількість 1; змінити можна далі на сторінці.
 * Це не `<form>`, щоб компонент можна було вбудовувати всередину інших форм. У плитках каталогу
 * і на `/add` замість нього кругла кнопка «+» (`QuickAdd`).
 */
export function AddToCollection({
  cardId,
  caption,
}: {
  cardId: string;
  /** Назва картки для підписів доступності. */
  caption?: string;
}) {
  const [status, setStatus] = useState<CollectionStatus>("have");
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    setErr(null);
    startTransition(async () => {
      const res = await submitAddToCollection(cardId, status);
      if (res.ok) setDone(true);
      else setErr(res.message);
    });
  }

  if (done) {
    return (
      <p role="status" className="flex flex-wrap items-center gap-2 text-[13px] text-fg">
        У колекції <StatusBadge status={status} always />
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={`add-status-${cardId}`} className="sr-only">
          Статус
        </label>
        <select
          id={`add-status-${cardId}`}
          aria-label={caption ? `Статус для «${caption}»` : undefined}
          value={status}
          onChange={(e) => {
            if (isCollectionStatus(e.target.value)) setStatus(e.target.value);
          }}
          className={`${selectClasses} w-auto`}
        >
          {COLLECTION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>
        <Button
          size="sm"
          aria-label={caption ? `Додати «${caption}» в колекцію` : undefined}
          onClick={submit}
          disabled={pending}
        >
          {pending ? "Додаю…" : "Додати в колекцію"}
        </Button>
      </div>
      {err && (
        <p role="alert" className="text-xs text-danger-ink">
          {err}
        </p>
      )}
    </div>
  );
}
