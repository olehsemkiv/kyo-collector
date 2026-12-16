"use client";

import { useActionState, useState } from "react";
import { AddToCollection } from "@/components/collection/add-to-collection";
import { FeatureToggle } from "@/components/collection/feature-toggle";
import { STATUS_ICONS, StatusBadge } from "@/components/collection/status-badge";
import { ConfirmForm } from "@/components/ui/confirm-form";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Button } from "@/components/ui/button";
import { hintClasses, inputClasses, labelClasses } from "@/components/ui/form-controls";
import { InlineAlert } from "@/components/ui/inline-alert";
import { Panel } from "@/components/ui/panel";
import { COLLECTION_STATUSES, STATUS_LABELS, type CollectionStatus } from "@/lib/collection/status";
import type { CollectionItem } from "@/lib/types/card";
import type { CardFormState } from "../actions";
import { removeFromCollection, updateCollectionItem } from "../collection-actions";

const initialState: CardFormState = { status: "idle" };
const inputClass = inputClasses;
const labelClass = labelClasses;

export function MyItemPanel({ cardId, item }: { cardId: string; item: CollectionItem | null }) {
  if (!item) {
    return (
      <Panel title="Моя колекція" className="space-y-3">
        <p className="text-sm text-muted">Цієї картки немає у вашій колекції.</p>
        <AddToCollection cardId={cardId} />
      </Panel>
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
    <Panel aria-labelledby="my-item-title" className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="my-item-title" className="text-base font-semibold text-fg">
          Моя колекція
        </h2>
        <StatusBadge status={item.status} always />
        {item.status !== "wishlist" && (
          <span className="text-sm text-fg tabular-nums">×{item.quantity}</span>
        )}
      </div>

      {!isEditing ? (
        <>
          {item.note && (
            <p className="whitespace-pre-wrap break-words text-sm text-fg">{item.note}</p>
          )}
          {item.status === "have" && (
            <FeatureToggle cardId={cardId} featured={item.featured_at != null} variant="full" />
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={() => setEditing(true)}>
              Змінити
            </Button>
            <ConfirmForm
              action={removeAction}
              confirm={{
                title: "Прибрати з колекції?",
                message: "Прибрати картку зі своєї колекції? У каталозі вона залишиться.",
                confirmLabel: "Прибрати",
                danger: true,
              }}
            >
              <input type="hidden" name="cardId" value={cardId} />
              <Button type="submit" variant="danger" disabled={removePending}>
                {removePending ? "Видалення…" : "Прибрати з колекції"}
              </Button>
            </ConfirmForm>
          </div>
          {removeState.status === "error" && removeState.message && (
            <InlineAlert tone="danger">{removeState.message}</InlineAlert>
          )}
        </>
      ) : (
        <form action={saveAction} className="space-y-3">
          <input type="hidden" name="cardId" value={cardId} />
          <div>
            <SegmentedControl
              legend="Статус"
              name="status"
              wrapOnNarrow
              value={status}
              onChange={setStatus}
              options={COLLECTION_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s], icon: STATUS_ICONS[s] }))}
            />
            {errors.status && (
              <p role="alert" className="mt-1 text-sm text-danger-ink">
                {errors.status}
              </p>
            )}
          </div>
          {item.featured_at != null && status !== "have" && (
            <p className="text-sm text-warning-ink" role="status">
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
                <p role="alert" className="mt-1 text-sm text-danger-ink">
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
            <p className={`${hintClasses} tabular-nums`}>{[...note].length}/500</p>
            {errors.note && (
              <p role="alert" className="mt-1 text-sm text-danger-ink">
                {errors.note}
              </p>
            )}
          </div>
          {saveState.status === "error" && saveState.message && (
            <InlineAlert tone="danger">{saveState.message}</InlineAlert>
          )}
          <div className="flex items-center gap-2">
            <Button type="submit" disabled={savePending}>
              {savePending ? "Збереження…" : "Зберегти"}
            </Button>
            <Button variant="ghost" onClick={() => setEditing(false)} disabled={savePending}>
              Скасувати
            </Button>
          </div>
        </form>
      )}
    </Panel>
  );
}
