"use client";

import { useActionState, useState } from "react";
import { AddToCollection } from "@/components/collection/add-to-collection";
import { FeatureToggle } from "@/components/collection/feature-toggle";
import { StatusBadge } from "@/components/collection/status-badge";
import { COLLECTION_STATUSES, STATUS_LABELS, type CollectionStatus } from "@/lib/collection/status";
import type { CollectionItem } from "@/lib/types/card";
import type { CardFormState } from "../actions";
import { removeFromCollection, updateCollectionItem } from "../collection-actions";

const initialState: CardFormState = { status: "idle" };
const inputClass = "w-full rounded-md border border-zinc-300 px-3 py-2 text-sm";
const labelClass = "block text-sm font-medium text-zinc-700";

export function MyItemPanel({ cardId, item }: { cardId: string; item: CollectionItem | null }) {
  if (!item) {
    return (
      <section aria-labelledby="my-item-title" className="space-y-2 rounded-md border border-zinc-200 p-4">
        <h2 id="my-item-title" className="text-sm font-semibold text-zinc-900">
          Моя колекція
        </h2>
        <p className="text-sm text-zinc-600">Цієї картки немає у вашій колекції.</p>
        <AddToCollection cardId={cardId} />
      </section>
    );
  }
  return <ItemView key={item.updated_at} cardId={cardId} item={item} />;
}

function ItemView({ cardId, item }: { cardId: string; item: CollectionItem }) {
  const [editing, setEditing] = useState(false);
  const [status, setStatus] = useState<CollectionStatus>(item.status);
  const [quantity, setQuantity] = useState(String(item.quantity));
  const [note, setNote] = useState(item.note ?? "");

  const [saveState, saveAction, savePending] = useActionState(updateCollectionItem, initialState);
  const [removeState, removeAction, removePending] = useActionState(removeFromCollection, initialState);

  // Після успішного збереження сторінка перерендериться (новий updated_at -> новий key), форма закриється.
  const isEditing = editing && saveState.status !== "success";

  const errors = saveState.status === "error" ? (saveState.errors ?? {}) : {};

  return (
    <section aria-labelledby="my-item-title" className="space-y-3 rounded-md border border-zinc-200 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="my-item-title" className="text-sm font-semibold text-zinc-900">
          Моя колекція
        </h2>
        <StatusBadge status={item.status} always />
        {item.status !== "wishlist" && <span className="text-sm text-zinc-700">×{item.quantity}</span>}
      </div>

      {!isEditing ? (
        <>
          {item.note && (
            <p className="whitespace-pre-wrap break-words text-sm text-zinc-700">{item.note}</p>
          )}
          {item.status === "have" && (
            <FeatureToggle cardId={cardId} featured={item.featured_at != null} variant="full" />
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="rounded-md border border-zinc-300 px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Змінити
            </button>
            <form
              action={removeAction}
              onSubmit={(e) => {
                if (!window.confirm("Прибрати картку зі своєї колекції? У каталозі вона залишиться.")) {
                  e.preventDefault();
                }
              }}
            >
              <input type="hidden" name="cardId" value={cardId} />
              <button
                type="submit"
                disabled={removePending}
                className="rounded-md px-3 py-2 text-sm text-red-600 hover:bg-red-50 disabled:opacity-50"
              >
                {removePending ? "Видалення…" : "Прибрати з колекції"}
              </button>
            </form>
          </div>
          {removeState.status === "error" && removeState.message && (
            <p role="alert" className="text-sm text-red-600">
              {removeState.message}
            </p>
          )}
        </>
      ) : (
        <form action={saveAction} className="space-y-3">
          <input type="hidden" name="cardId" value={cardId} />
          <div className="max-w-xs">
            <label htmlFor="item-status" className={labelClass}>
              Статус
            </label>
            <select
              id="item-status"
              name="status"
              value={status}
              onChange={(e) => setStatus(e.target.value as CollectionStatus)}
              className={inputClass}
            >
              {COLLECTION_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
            {errors.status && (
              <p role="alert" className="mt-1 text-sm text-red-600">
                {errors.status}
              </p>
            )}
          </div>
          {item.featured_at != null && status !== "have" && (
            <p className="text-sm text-amber-800" role="status">
              Картка зникне з вітрини
            </p>
          )}
          {status !== "wishlist" && (
            <div className="max-w-40">
              <label htmlFor="item-qty" className={labelClass}>
                Кількість
              </label>
              <input
                id="item-qty"
                name="quantity"
                type="number"
                inputMode="numeric"
                min={1}
                max={99}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
                className={inputClass}
              />
              {errors.quantity && (
                <p role="alert" className="mt-1 text-sm text-red-600">
                  {errors.quantity}
                </p>
              )}
            </div>
          )}
          <div>
            <label htmlFor="item-note" className={labelClass}>
              Нотатка
            </label>
            <textarea
              id="item-note"
              name="note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              rows={3}
              className={inputClass}
            />
            <p className="mt-1 text-xs text-zinc-500">{[...note].length}/500</p>
            {errors.note && (
              <p role="alert" className="mt-1 text-sm text-red-600">
                {errors.note}
              </p>
            )}
          </div>
          {saveState.status === "error" && saveState.message && (
            <p role="alert" className="text-sm text-red-600">
              {saveState.message}
            </p>
          )}
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={savePending}
              className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50"
            >
              {savePending ? "Збереження…" : "Зберегти"}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              disabled={savePending}
              className="rounded-md px-3 py-2 text-sm text-zinc-600 hover:bg-zinc-100 disabled:opacity-50"
            >
              Скасувати
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
