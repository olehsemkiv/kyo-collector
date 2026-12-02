"use client";

import { useActionState } from "react";
import { addToCollection } from "@/app/(app)/cards/collection-actions";
import type { CardFormState } from "@/app/(app)/cards/actions";
import { COLLECTION_STATUSES, STATUS_LABELS } from "@/lib/collection/status";

const initialState: CardFormState = { status: "idle" };

/** Компактна форма «Додати в колекцію» (статус + кнопка). Кількість 1; змінити можна на сторінці картки. */
export function AddToCollection({ cardId, compact = false }: { cardId: string; compact?: boolean }) {
  const [state, action, pending] = useActionState(addToCollection, initialState);
  const err = state.status === "error" ? (state.message ?? Object.values(state.errors ?? {})[0]) : null;

  return (
    <form action={action} className={compact ? "space-y-1" : "space-y-2"}>
      <input type="hidden" name="cardId" value={cardId} />
      <input type="hidden" name="quantity" value="1" />
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={`add-status-${cardId}`} className="sr-only">
          Статус
        </label>
        <select
          id={`add-status-${cardId}`}
          name="status"
          defaultValue="have"
          className="rounded-md border border-zinc-300 px-2 py-1.5 text-sm"
        >
          {COLLECTION_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s]}
            </option>
          ))}
        </select>
        <button
          type="submit"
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
    </form>
  );
}
