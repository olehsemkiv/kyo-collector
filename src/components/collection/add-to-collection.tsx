"use client";

import { useState, useTransition } from "react";
import { addToCollection } from "@/app/(app)/cards/collection-actions";
import type { CardFormState } from "@/app/(app)/cards/actions";
import {
  COLLECTION_STATUSES,
  STATUS_LABELS,
  isCollectionStatus,
  type CollectionStatus,
} from "@/lib/collection/status";
import { StatusBadge } from "./status-badge";

const initialState: CardFormState = { status: "idle" };

/**
 * Компактне «Додати в колекцію» (статус + кнопка). Кількість 1; змінити можна на сторінці картки.
 * Це не `<form>`, щоб компонент можна було вбудовувати всередину інших форм і посилань-плиток.
 */
export function AddToCollection({
  cardId,
  caption,
  compact = false,
}: {
  cardId: string;
  /** Назва картки для підписів доступності. */
  caption?: string;
  compact?: boolean;
}) {
  const [status, setStatus] = useState<CollectionStatus>("have");
  const [state, setState] = useState<CardFormState>(initialState);
  const [pending, startTransition] = useTransition();
  const err = state.status === "error" ? (state.message ?? Object.values(state.errors ?? {})[0]) : null;

  function submit() {
    const fd = new FormData();
    fd.set("cardId", cardId);
    fd.set("status", status);
    fd.set("quantity", "1");
    setState(initialState);
    startTransition(async () => {
      try {
        setState(await addToCollection(initialState, fd));
      } catch {
        setState({ status: "error", message: "Не вдалося додати. Спробуйте ще раз" });
      }
    });
  }

  if (state.status === "success") {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-zinc-700">
        У колекції <StatusBadge status={status} always />
      </p>
    );
  }

  return (
    <div className={compact ? "space-y-1" : "space-y-2"}>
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
          className="rounded-md border border-zinc-300 px-2 py-1.5 text-sm"
        >
          {COLLECTION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-label={caption ? `Додати «${caption}» в колекцію` : undefined}
          onClick={submit}
          disabled={pending}
          className="rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
        >
          {pending ? "Додавання…" : "Додати в колекцію"}
        </button>
      </div>
      {err && (
        <p role="alert" className="text-sm text-red-600">
          {err}
        </p>
      )}
    </div>
  );
}
