"use client";

import { Button } from "@/components/ui/button";
import type { GroupKind } from "@/lib/types/catalog";
import { setGroupKind } from "./actions";
import { useCatalogAction } from "./use-catalog-action";

/** Перемикач «Зробити соло» / «Зробити гуртом» (лише для автора групи). */
export function KindToggle({ groupId, kind }: { groupId: string; kind: GroupKind }) {
  const [state, action, pending] = useCatalogAction(setGroupKind);
  const toSolo = kind === "group";
  const confirmText = toSolo
    ? "Зробити виконавця соло? Єдина учасниця отримає назву виконавця."
    : "Зробити соло-виконавця гуртом? Тоді можна буде додавати учасниць.";
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!window.confirm(confirmText)) e.preventDefault();
      }}
      className="inline-flex flex-wrap items-center gap-2"
    >
      <input type="hidden" name="id" value={groupId} />
      <input type="hidden" name="kind" value={toSolo ? "solo" : "group"} />
      <Button type="submit" variant="secondary" size="sm" disabled={pending}>
        {toSolo ? "Зробити соло" : "Зробити гуртом"}
      </Button>
      {state.status === "error" && state.message && (
        <span role="alert" className="text-xs text-danger-ink">
          {state.message}
        </span>
      )}
    </form>
  );
}
